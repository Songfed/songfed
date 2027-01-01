import {
  Announce,
  Audio,
  Create,
  type Link,
  Note,
  type Object as APObject,
  Video,
} from "@fedify/vocab";
import { eq } from "drizzle-orm";

import type { App } from "../../app.ts";
import { tracks, users } from "../../db/schema/index.ts";
import type { UserRow } from "../../present/index.ts";
import { createContext } from "../objects.ts";
import { type Loaders, signedLoader } from "./loaders.ts";
import { actorById, REFRESH_MS } from "./people.ts";
import { persistTrack, type Playable } from "./tracks.ts";

const BACKFILL_ITEMS = 30;
const EMPTY_REFRESH_MS = 5 * 60_000;
/** Every track can take a few requests, and the pages that list them come on top. */
const BUDGET = { requests: 200, seconds: 120 };

/** At most once a day, or every few minutes while there is nothing to show. */
export async function queueBackfill(app: App, user: UserRow) {
  if (!user.domain) {
    return;
  }

  const age = Date.now() - (user.backfilledAt?.getTime() ?? 0);

  if (age < EMPTY_REFRESH_MS) {
    return;
  }

  if (age < REFRESH_MS) {
    const [track] = await app.db
      .select({ id: tracks.id })
      .from(tracks)
      .where(eq(tracks.userId, user.id))
      .limit(1);

    if (track) {
      return;
    }
  }

  await app.jobs.add("backfill-user", { userId: user.id }, { key: user.id });
}

/** Reads a remote person's newest tracks, and what changed on their profile. */
export async function backfillUser(app: App, userId: string) {
  const [user] = await app.db.select().from(users).where(eq(users.id, userId));

  if (!user?.outbox || user.suspendedAt || user.deletedAt) {
    return;
  }

  const ctx = createContext(app);
  const loaders = { documentLoader: await signedLoader(ctx, BUDGET) };

  // Without followers here, their server doesn't tell about a new name or picture.
  if (user.apId) {
    await actorById(app, new URL(user.apId), () => ctx.lookupObject(user.apId!, loaders), loaders);
  }

  const outbox = await ctx.lookupObject(user.outbox, loaders);

  if (outbox && "getItems" in outbox) {
    let seen = 0;

    for await (const item of ctx.traverseCollection(outbox as never, {
      ...loaders,
      suppressError: true,
    })) {
      if (++seen > BACKFILL_ITEMS) {
        break;
      }

      const track = await ownTrack(item, user.apId, loaders);

      if (!track) {
        continue;
      }

      // One that can't be read must not keep the others away.
      await persistTrack(app, track, user, loaders).catch((err) =>
        app.log.info({ err, track: track.id?.href }, "could not read an older track"),
      );
    }
  }

  await app.db.update(users).set({ backfilledAt: new Date() }).where(eq(users.id, userId));
}

/** The track that an item of someone's outbox publishes. null for anything else, such as a repost. */
async function ownTrack(
  item: APObject | Link,
  ownerId: string | null,
  loaders: Loaders,
): Promise<Playable | null> {
  if (!ownerId || !(item instanceof Create || item instanceof Announce)) {
    return null;
  }

  if (item.actorId?.href !== ownerId) {
    return null;
  }

  const object = () => item.getObject(loaders).catch(() => null);

  if (item instanceof Announce) {
    // A PeerTube channel announces its own videos. Reposts of others are not fetched.
    if (item.objectId?.host !== new URL(ownerId).host) {
      return null;
    }

    const video = await object();

    return video instanceof Video ? video : null;
  }

  const created = await object();

  if (created instanceof Audio) {
    return created;
  }

  // A post that answers something is a comment.
  return created instanceof Note && !created.replyTargetId ? created : null;
}
