import { and, desc, eq, lt, sql } from "drizzle-orm";

import type { App } from "../../app.ts";
import type { Tx } from "../../db/index.ts";
import { history, plays, trackDays, tracks, users } from "../../db/schema/index.ts";
import { afterKeyset, encodeKeyset, type PageInput, paginate } from "../../lib/cursor.ts";
import { utcDay } from "../../lib/days.ts";
import { toTracks, trackWithUser, viewableTrack, type ViewerId } from "../../present/index.ts";
import { findTrack, ownerJoin } from "./find.ts";

const PLAY_WINDOW_MS = 30 * 60_000;

/** Counts a play, at most once per listener every half hour. */
export async function recordPlay(app: App, id: string, viewer: ViewerId, listener: string) {
  const { user: owner } = await findTrack(app, id, viewer);

  await app.db.transaction(async (tx) => {
    const [counted] = await tx
      .insert(plays)
      .values({ trackId: id, listener })
      .onConflictDoUpdate({
        target: [plays.trackId, plays.listener],
        set: { playedAt: new Date() },
        setWhere: lt(plays.playedAt, new Date(Date.now() - PLAY_WINDOW_MS)),
      })
      .returning();

    if (counted) {
      await countPlay(tx, id, owner.domain === null);
    }

    if (viewer) {
      await tx
        .insert(history)
        .values({ userId: viewer, trackId: id })
        .onConflictDoUpdate({
          target: [history.userId, history.trackId],
          set: { playedAt: new Date() },
        });
    }
  });
}

async function countPlay(tx: Tx, trackId: string, isLocal: boolean) {
  await tx
    .update(tracks)
    .set({ playCount: sql`${tracks.playCount} + 1` })
    .where(eq(tracks.id, trackId));

  // Artists elsewhere have no page here that could show it.
  if (!isLocal) {
    return;
  }

  await tx
    .insert(trackDays)
    .values({ trackId, day: utcDay(new Date()), plays: 1 })
    .onConflictDoUpdate({
      target: [trackDays.trackId, trackDays.day],
      set: { plays: sql`${trackDays.plays} + 1` },
    });
}

export async function deleteOldPlays(app: App) {
  await app.db.delete(plays).where(lt(plays.playedAt, new Date(Date.now() - 24 * 3_600_000)));
}

export async function listHistory(app: App, userId: string, { cursor, limit }: PageInput) {
  const rows = await app.db
    .select({ ...trackWithUser, at: history.playedAt, id: tracks.id })
    .from(history)
    .innerJoin(tracks, eq(tracks.id, history.trackId))
    .innerJoin(users, ownerJoin)
    .where(
      and(
        eq(history.userId, userId),
        viewableTrack(userId),
        afterKeyset(cursor, history.playedAt, tracks.id),
      ),
    )
    .orderBy(desc(history.playedAt), desc(tracks.id))
    .limit(limit + 1);
  const { items, nextCursor } = paginate(rows, limit, encodeKeyset);
  const list = await toTracks(app, items, userId);

  return {
    items: items.flatMap((row, i) => {
      const track = list[i];

      return track ? [{ playedAt: row.at.toISOString(), track }] : [];
    }),
    nextCursor,
  };
}
