import { Announce, Audio, Create, Note, Video } from "@fedify/vocab";
import { eq } from "drizzle-orm";

import type { App } from "../../app.ts";
import { tracks, users } from "../../db/schema/index.ts";
import type { UserRow } from "../../present/index.ts";
import { createContext } from "../objects.ts";
import { signedLoader } from "./loaders.ts";
import { REFRESH_MS } from "./people.ts";
import { persistTrack, type Playable } from "./tracks.ts";

const BACKFILL_ITEMS = 30;
const EMPTY_REFRESH_MS = 5 * 60_000;

/** At most once a day, or every few minutes while there is nothing to show. */
export async function queueBackfill(app: App, user: UserRow) {
  if (!user.domain) return;
  const age = Date.now() - (user.backfilledAt?.getTime() ?? 0);
  if (age < EMPTY_REFRESH_MS) return;
  if (age < REFRESH_MS) {
    const [track] = await app.db
      .select({ id: tracks.id })
      .from(tracks)
      .where(eq(tracks.userId, user.id))
      .limit(1);
    if (track) return;
  }
  await app.jobs.add("backfill-user", { userId: user.id }, { key: user.id });
}

/** Reads a remote person's newest tracks, so their profile isn't empty. */
export async function backfillUser(app: App, userId: string) {
  const [user] = await app.db.select().from(users).where(eq(users.id, userId));
  if (!user?.outbox || user.suspendedAt || user.deletedAt) return;
  const ctx = createContext(app);
  const loaders = { documentLoader: await signedLoader(ctx) };
  const outbox = await ctx.lookupObject(user.outbox, loaders);
  if (outbox && "getItems" in outbox) {
    let seen = 0;
    for await (const item of ctx.traverseCollection(outbox as never, {
      ...loaders,
      suppressError: true,
    })) {
      if (++seen > BACKFILL_ITEMS) break;
      if (!(item instanceof Create || item instanceof Announce)) continue;
      if (item.actorId?.href !== user.apId) continue;
      // A PeerTube channel announces its own videos. Reposts of others are not fetched.
      const own = item.objectId?.host === new URL(user.apId).host;
      if (item instanceof Announce && !own) continue;
      const object = await item.getObject(loaders).catch(() => null);
      const isTrack =
        item instanceof Announce
          ? object instanceof Video
          : object instanceof Audio || (object instanceof Note && !object.replyTargetId);
      if (isTrack) await persistTrack(app, object as Playable, user, loaders);
    }
  }
  await app.db.update(users).set({ backfilledAt: new Date() }).where(eq(users.id, userId));
}
