import { Audio, Delete, PUBLIC_COLLECTION, Tombstone, Update } from "@fedify/vocab";
import { and, eq, isNull } from "drizzle-orm";

import type { App } from "../../app.ts";
import { tracks, users } from "../../db/schema/index.ts";
import { trackColumns, type TrackRow } from "../../present/index.ts";
import { createActivity, createContext, toAudio, trackUri } from "../objects.ts";
import { remoteFollowers, trackAudience } from "./audience.ts";
import { fragment, send } from "./send.ts";

/** Brings followers up to date: announces, updates or withdraws a local track. */
export async function syncTrack(app: App, trackId: string) {
  const [row] = await app.db
    .select({ track: trackColumns, user: users })
    .from(tracks)
    .innerJoin(users, eq(users.id, tracks.userId))
    .where(eq(tracks.id, trackId));

  if (!row || row.user.domain) {
    return;
  }

  const { track, user } = row;
  const ctx = createContext(app);
  const uri = trackUri(ctx, track);

  if (track.state === "ready" && track.visibility === "public" && !track.announcedAt) {
    // Only one caller wins, so followers never get two Creates.
    const announcedAt = new Date();
    const [won] = await app.db
      .update(tracks)
      .set({ announcedAt })
      .where(and(eq(tracks.id, trackId), isNull(tracks.announcedAt)))
      .returning({ id: tracks.id });

    if (!won) {
      return;
    }

    await send(
      ctx,
      user.id,
      await remoteFollowers(app, user.id),
      createActivity(app, ctx, { ...track, announcedAt }, user),
      uri.href,
    );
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
