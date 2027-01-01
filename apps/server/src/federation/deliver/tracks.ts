import { Audio, Delete, PUBLIC_COLLECTION, Tombstone, Update } from "@fedify/vocab";
import { and, eq, isNull } from "drizzle-orm";

import type { App } from "../../app.ts";
import { tracks, users } from "../../db/schema/index.ts";
import { trackColumns, type TrackRow } from "../../present/index.ts";
import { createActivity, createContext, toAudio, trackUri } from "../objects.ts";
import { remoteFollowers, trackAudience } from "./audience.ts";
import { fragment, send } from "./send.ts";

async function findWithOwner(app: App, trackId: string) {
  const [row] = await app.db
    .select({ track: trackColumns, user: users })
    .from(tracks)
    .innerJoin(users, eq(users.id, tracks.userId))
    .where(eq(tracks.id, trackId));

  return row;
}

/** Brings followers up to date: announces, updates or withdraws a local track. */
export async function syncTrack(app: App, trackId: string) {
  const row = await findWithOwner(app, trackId);

  if (!row || row.user.domain) {
    return;
  }

  const { track, user } = row;
  const ctx = createContext(app);
  const uri = trackUri(ctx, track);

  if (track.state === "ready" && track.visibility === "public" && !track.announcedAt) {
    await queueAnnouncement(app, trackId);
  } else if (track.announcedAt && track.visibility === "private") {
    await app.db.update(tracks).set({ announcedAt: null }).where(eq(tracks.id, trackId));
    await deleteTrack(app, track);
  } else if (track.announcedAt) {
    const object = toAudio(app, ctx, track, user);

    await send(
      ctx,
      user.id,
      await trackAudience(app, track),
      new Update({
        id: fragment(uri, `update-${Date.now()}`),
        actor: ctx.getActorUri(user.id),
        object,
        tos: object.toIds,
        ccs: object.ccIds,
      }),
      uri.href,
    );
  }
}

/**
 * Marks the track as announced and queues the announcement together, so neither can happen
 * without the other. Only one caller wins, so followers never get two Creates.
 */
async function queueAnnouncement(app: App, trackId: string) {
  await app.db.transaction(async (tx) => {
    const [won] = await tx
      .update(tracks)
      .set({ announcedAt: new Date() })
      .where(and(eq(tracks.id, trackId), isNull(tracks.announcedAt)))
      .returning({ id: tracks.id });

    if (won) {
      await app.jobs.add("announce-track", { trackId }, { tx });
    }
  });
  app.jobs.wake();
}

/** Tells followers about a new track. A repeated try sends the same id, which servers ignore. */
export async function announceTrack(app: App, trackId: string) {
  const row = await findWithOwner(app, trackId);

  if (!row?.track.announcedAt) {
    return;
  }

  // It was changed before anyone heard of it, so making it public later announces it again.
  if (row.track.visibility !== "public") {
    await app.db.update(tracks).set({ announcedAt: null }).where(eq(tracks.id, trackId));

    return;
  }

  const { track, user } = row;
  const ctx = createContext(app);

  await send(
    ctx,
    user.id,
    await remoteFollowers(app, user.id),
    createActivity(app, ctx, track, user),
    trackUri(ctx, track).href,
  );
}

/** Call before the row goes away, since the audience comes from it. */
export async function deleteTrack(app: App, track: TrackRow) {
  if (!track.publishedAt) {
    return;
  }

  const ctx = createContext(app);
  const uri = trackUri(ctx, track);

  await send(
    ctx,
    track.userId,
    await trackAudience(app, track),
    new Delete({
      id: fragment(uri, `delete-${Date.now()}`),
      actor: ctx.getActorUri(track.userId),
      object: new Tombstone({ id: uri, formerType: Audio }),
      to: PUBLIC_COLLECTION,
    }),
    uri.href,
  );
}
