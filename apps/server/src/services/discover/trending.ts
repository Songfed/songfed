import { and, desc, inArray, sql } from "drizzle-orm";

import type { App } from "../../app.ts";
import { tracks, users } from "../../db/schema/index.ts";
import { decodeOffset, encodeOffset, paginate } from "../../lib/cursor.ts";
import {
  listedTrack,
  notMuted,
  toTracks,
  trackWithUser,
  type ViewerId,
} from "../../present/index.ts";
import { ownerJoin } from "../tracks/find.ts";
import { filters, type ListInput } from "./filters.ts";

/** Attention divided by age, so new tracks get their chance. */
const heat = sql`(${tracks.playCount} + 3 * ${tracks.likeCount} + 5 * ${tracks.repostCount} + 2 * ${tracks.commentCount} + 1) / power(extract(epoch from now() - ${tracks.publishedAt}) / 3600 + 12, 1.3)`;

const CHART_LENGTH = 500;
const CHART_SECONDS = 60;

type TrendingInput = ListInput & { days: number };

/** Weighing every track of the past weeks is slow and gives everyone the same order, so it is kept for a minute. */
const chart = (app: App, input: TrendingInput) =>
  app.cache.get(
    `trending:${JSON.stringify([input.days, input.scope, input.tag, input.genre])}`,
    CHART_SECONDS,
    async () => {
      const rows = await app.db
        .select({ id: tracks.id })
        .from(tracks)
        .innerJoin(users, ownerJoin)
        .where(
          and(
            listedTrack(null),
            sql`${tracks.publishedAt} > now() - ${input.days} * interval '1 day'`,
            filters(input),
          ),
        )
        .orderBy(desc(heat), desc(tracks.id))
        .limit(CHART_LENGTH);

      return rows.map((row) => row.id);
    },
  );

export async function trending(app: App, viewer: ViewerId, input: TrendingInput) {
  const offset = decodeOffset(input.cursor);
  const ids = await chart(app, input);

  if (ids.length === 0) {
    return { items: [], nextCursor: null };
  }

  // What this viewer may see is asked every time.
  const rows = await app.db
    .select(trackWithUser)
    .from(tracks)
    .innerJoin(users, ownerJoin)
    .where(and(inArray(tracks.id, ids), listedTrack(viewer), notMuted(viewer)))
    .orderBy(sql`array_position(${`{${ids.join(",")}}`}::uuid[], ${tracks.id})`)
    .offset(offset)
    .limit(input.limit + 1);
  const { items, nextCursor } = paginate(rows, input.limit, () =>
    encodeOffset(offset + input.limit),
  );

  return { items: await toTracks(app, items, viewer), nextCursor };
}

export const trendingTags = (app: App, limit: number) =>
  app.cache.get(`tags:${limit}`, CHART_SECONDS, async () => {
    const rows = await app.db.execute<{ tag: string; tracks: number }>(sql`
      select tag, count(*)::int as tracks from (
        select unnest(${tracks.tags}) as tag from (
          select ${tracks.tags} from ${tracks} join ${users} on ${ownerJoin}
          where ${listedTrack(null)} and ${tracks.publishedAt} is not null
          order by ${tracks.publishedAt} desc limit 3000
        ) tracks
      ) t group by tag order by tracks desc, tag limit ${limit}`);

    return { items: rows.map(({ tag, tracks }) => ({ tag, tracks })) };
  });
