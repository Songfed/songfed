import { and, desc, eq, ne, or, type SQL, sql } from "drizzle-orm";

import type { App } from "../app.ts";
import { follows, playlists, tracks, users } from "../db/schema/index.ts";
import { afterKeyset, decodeOffset, encodeKeyset, encodeOffset, paginate } from "../lib/cursor.ts";
import { normalizeTag } from "../lib/text.ts";
import {
  activeUser,
  listedTrack,
  notBlocked,
  toTracks,
  toUser,
  trackWithUser,
  type ViewerId,
} from "../present/index.ts";
import { searchPlaylists } from "./playlists/lists.ts";
import { findTrack } from "./tracks/find.ts";

type ListInput = {
  cursor?: string;
  limit: number;
  tag?: string;
  genre?: string;
  scope: "all" | "local";
};

const ownerJoin = eq(users.id, tracks.userId);

const filters = ({ tag, genre, scope }: ListInput) =>
  and(
    tag ? sql`${tracks.tags} @> array[${normalizeTag(tag) ?? ""}]::text[]` : undefined,
    genre ? sql`lower(${tracks.genre}) = ${genre.toLowerCase()}` : undefined,
    scope === "local" ? sql`${users.domain} is null` : undefined,
  );

export async function latest(app: App, viewer: ViewerId, input: ListInput) {
  const rows = await app.db
    .select({ ...trackWithUser, at: tracks.publishedAt, id: tracks.id })
    .from(tracks)
    .innerJoin(users, ownerJoin)
    .where(
      and(
        listedTrack(viewer),
        sql`${tracks.publishedAt} is not null`,
        filters(input),
        afterKeyset(input.cursor, tracks.publishedAt, tracks.id),
      ),
    )
    .orderBy(desc(tracks.publishedAt), desc(tracks.id))
    .limit(input.limit + 1);
  const { items, nextCursor } = paginate(rows, input.limit, (row) =>
    encodeKeyset({ at: row.at ?? new Date(0), id: row.id }),
  );
  return { items: await toTracks(app, items, viewer), nextCursor };
}

/** Attention divided by age, so new tracks get their chance. */
const heat = sql`(${tracks.playCount} + 3 * ${tracks.likeCount} + 5 * ${tracks.repostCount} + 2 * ${tracks.commentCount} + 1) / power(extract(epoch from now() - ${tracks.publishedAt}) / 3600 + 12, 1.3)`;

export async function trending(app: App, viewer: ViewerId, input: ListInput & { days: number }) {
  const offset = decodeOffset(input.cursor);
  const rows = await app.db
    .select(trackWithUser)
    .from(tracks)
    .innerJoin(users, ownerJoin)
    .where(
      and(
        listedTrack(viewer),
        sql`${tracks.publishedAt} > now() - ${input.days} * interval '1 day'`,
        filters(input),
      ),
    )
    .orderBy(desc(heat), desc(tracks.id))
    .offset(offset)
    .limit(input.limit + 1);
  const { items, nextCursor } = paginate(rows, input.limit, () =>
    encodeOffset(offset + input.limit),
  );
  return { items: await toTracks(app, items, viewer), nextCursor };
}

export async function trendingTags(app: App, limit: number) {
  const rows = await app.db.execute<{ tag: string; tracks: number }>(sql`
    select tag, count(*)::int as tracks from (
      select unnest(${tracks.tags}) as tag from ${tracks} join ${users} on ${ownerJoin}
      where ${listedTrack(null)} order by ${tracks.publishedAt} desc nulls last limit 5000
    ) t group by tag order by tracks desc, tag limit ${limit}`);
  return { items: rows.map(({ tag, tracks }) => ({ tag, tracks })) };
}

export async function related(app: App, id: string, viewer: ViewerId, limit: number) {
  const { track } = await findTrack(app, id, viewer);
  const tags = sql`array[${sql.join(
    track.tags.map((tag) => sql`${tag}`),
    sql`, `,
  )}]::text[]`;
  const shared = sql`cardinality(array(select unnest(${tracks.tags}) intersect select unnest(${tags})))`;
  const rows = await app.db
    .select(trackWithUser)
    .from(tracks)
    .innerJoin(users, ownerJoin)
    .where(and(listedTrack(viewer), ne(tracks.id, id)))
    .orderBy(
      desc(
        sql`3 * ${shared} + (case when lower(${tracks.genre}) = lower(${track.genre ?? ""}) then 2 else 0 end) + (case when ${tracks.userId} = ${track.userId} then 2 else 0 end)`,
      ),
      desc(tracks.publishedAt),
    )
    .limit(limit);
  return { items: await toTracks(app, rows, viewer) };
}

const likePattern = (q: string) => `%${q.replace(/[\\%_]/g, "\\$&")}%`;

export async function search(
  app: App,
  viewer: ViewerId,
  {
    q,
    type,
    limit,
    offset,
  }: { q: string; type: "all" | "tracks" | "users" | "playlists"; limit: number; offset: number },
) {
  const pattern = likePattern(q.replace(/^[@#]/, ""));
  const wants = (kind: string) => type === "all" || type === kind;
  // Each word may be the start of a longer one, so results appear while typing.
  const words = q.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const query = words.map((word) => `${word}:*`).join(" & ");
  const matches = sql`${tracks.search} @@ to_tsquery('simple', ${query})`;
  const tag = normalizeTag(q);

  const trackRows = wants("tracks")
    ? await app.db
        .select(trackWithUser)
        .from(tracks)
        .innerJoin(users, ownerJoin)
        .where(
          and(
            listedTrack(viewer),
            or(
              words.length > 0 ? matches : undefined,
              sql`${tracks.title} ilike ${pattern}`,
              sql`${users.displayName} ilike ${pattern}`,
              tag ? sql`${tracks.tags} @> array[${tag}]::text[]` : undefined,
            ),
          ),
        )
        .orderBy(
          desc(
            sql`ts_rank(${tracks.search}, to_tsquery('simple', ${query})) + (case when ${tracks.title} ilike ${pattern} then 1 else 0 end)`,
          ),
          desc(tracks.likeCount),
          desc(tracks.id),
        )
        .limit(limit)
        .offset(offset)
    : [];
  const userRows = wants("users")
    ? await app.db
        .select()
        .from(users)
        .where(
          and(
            activeUser,
            notBlocked(viewer),
            sql`(${users.displayName} ilike ${pattern} or (${users.username} || coalesce('@' || ${users.domain}, '')) ilike ${pattern})`,
          ),
        )
        .orderBy(
          desc(sql`lower(${users.username}) = ${q.replace(/^@/, "").toLowerCase()}`),
          desc(
            sql`(select count(*) from ${follows} f where f.followee_id = ${users.id} and f.accepted)`,
          ),
          users.id,
        )
        .limit(limit)
        .offset(offset)
    : [];
  return {
    tracks: await toTracks(app, trackRows, viewer),
    users: userRows.map((row) => toUser(app.config, row)),
    playlists: wants("playlists")
      ? await searchPlaylists(
          app,
          sql`(${playlists.title} ilike ${pattern} or ${playlists.description} ilike ${pattern})` as SQL,
          viewer,
          limit,
          offset,
        )
      : [],
  };
}
