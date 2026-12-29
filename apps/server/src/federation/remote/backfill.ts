import { Audio, Create, Note } from "@fedify/vocab";
import { eq } from "drizzle-orm";

import type { App } from "../../app.ts";
import { users } from "../../db/schema/index.ts";
import type { UserRow } from "../../present/index.ts";
import { createContext } from "../objects.ts";
import { signedLoader } from "./loaders.ts";
import { REFRESH_MS } from "./people.ts";
import { persistTrack } from "./tracks.ts";

const BACKFILL_ITEMS = 30;

export async function queueBackfill(app: App, user: UserRow) {
  if (
    user.domain &&
    (!user.backfilledAt || Date.now() - user.backfilledAt.getTime() > REFRESH_MS)
  ) {
    await app.jobs.add("backfill-user", { userId: user.id }, { key: user.id });
  }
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
      if (!(item instanceof Create) || item.actorId?.href !== user.apId) continue;
      const object = await item.getObject(loaders).catch(() => null);
      if (object instanceof Audio || (object instanceof Note && !object.replyTargetId)) {
        await persistTrack(app, object, user, loaders);
      }
    }
  }
  await app.db.update(users).set({ backfilledAt: new Date() }).where(eq(users.id, userId));
}
