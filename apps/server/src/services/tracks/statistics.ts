import type { Statistics, StatisticsQuery } from "@app/contract";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";

import type { App } from "../../app.ts";
import { trackDays, tracks, users } from "../../db/schema/index.ts";
import { daysUntil } from "../../lib/days.ts";
import { imageUrl, trackPath } from "../../present/index.ts";
import { dailyPlaysSince } from "../settings.ts";
import { ownerJoin, ownTrack } from "./find.ts";

const TOP_TRACKS = 50;
const played = sql<number>`sum(${trackDays.plays})::int`;

/** Plays per day of someone's own tracks, or of one of them, and which were played most. */
export async function getStatistics(
  app: App,
  userId: string,
  { days: count, track: trackId }: StatisticsQuery,
): Promise<Statistics> {
  if (trackId) {
    await ownTrack(app, trackId, userId);
  }

  const days = daysUntil(new Date(), count);
  const own = and(
    eq(tracks.userId, userId),
    trackId ? eq(tracks.id, trackId) : undefined,
    gte(trackDays.day, days[0]!),
  );
  const [since, perDay, top] = await Promise.all([
    dailyPlaysSince(app),
    app.db
      .select({ day: trackDays.day, plays: played })
      .from(trackDays)
      .innerJoin(tracks, eq(tracks.id, trackDays.trackId))
      .where(own)
      .groupBy(trackDays.day),
    app.db
      .select({ id: trackDays.trackId, plays: played })
      .from(trackDays)
      .innerJoin(tracks, eq(tracks.id, trackDays.trackId))
      .where(own)
      .groupBy(trackDays.trackId)
      .orderBy(desc(played), trackDays.trackId)
      .limit(TOP_TRACKS),
  ]);
  // One track without plays is still shown, with a zero.
  const listed = top.length === 0 && trackId ? [{ id: trackId, plays: 0 }] : top;
  const byDay = new Map(perDay.map(({ day, plays }) => [day, plays]));
  const list = days.map((day) => ({ day, plays: byDay.get(day) ?? 0 }));

  return {
    since,
    plays: list.reduce((sum, { plays }) => sum + plays, 0),
    days: list,
    hasTracks: top.length > 0 || (await hasTracks(app, userId)),
    tracks: await describe(app, listed),
  };
}

async function hasTracks(app: App, userId: string) {
  const rows = await app.db
    .select({ id: tracks.id })
    .from(tracks)
    .where(eq(tracks.userId, userId))
    .limit(1);

  return rows.length > 0;
}

/** Adds what the list shows of each track. The waveforms stay out: they are most of a track's size. */
async function describe(app: App, top: { id: string; plays: number }[]) {
  if (top.length === 0) {
    return [];
  }

  const rows = await app.db
    .select({
      id: tracks.id,
      slug: tracks.slug,
      title: tracks.title,
      artwork: tracks.artwork,
      visibility: tracks.visibility,
      counts: {
        plays: tracks.playCount,
        likes: tracks.likeCount,
        reposts: tracks.repostCount,
        comments: tracks.commentCount,
      },
      owner: { username: users.username, domain: users.domain },
    })
    .from(tracks)
    .innerJoin(users, ownerJoin)
    .where(
      inArray(
        tracks.id,
        top.map(({ id }) => id),
      ),
    );
  const byId = new Map(rows.map((row) => [row.id, row]));

  return top.flatMap(({ id, plays }) => {
    const row = byId.get(id);

    if (!row) {
      return [];
    }

    const { slug, artwork, owner, ...track } = row;

    return [
      {
        plays,
        track: {
          ...track,
          path: trackPath(owner, slug),
          artworkUrl: imageUrl(app.config, artwork),
        },
      },
    ];
  });
}
