import { and, desc, type SQL, sql } from "drizzle-orm";

import type { App } from "../../app.ts";
import { playlists, tracks, users } from "../../db/schema/index.ts";
import { normalizeTag } from "../../lib/text.ts";
import {
  activeUser,
  handleText,
  listedTrack,
  notBlocked,
  toTracks,
  toUser,
  trackWithUser,
  type ViewerId,
} from "../../present/index.ts";
import { searchPlaylists } from "../playlists/lists.ts";
import { ownerJoin } from "../tracks/find.ts";

type SearchInput = {
  q: string;
  type: "all" | "tracks" | "users" | "playlists";
  limit: number;
  offset: number;
};

/** A common word can match most tracks. No more than this many matches of each kind are ranked. */
const MATCHES = 5000;

const likePattern = (q: string) => `%${q.replace(/[\\%_]/g, "\\$&")}%`;

export async function search(app: App, viewer: ViewerId, input: SearchInput) {
  const { q, type, limit, offset } = input;
  const pattern = likePattern(q.replace(/^[@#]/, ""));
  const wants = (kind: string) => type === "all" || type === kind;
  const [trackRows, userRows, playlistRows] = await Promise.all([
    wants("tracks") ? searchTracks(app, viewer, pattern, input) : [],
    wants("users") ? searchUsers(app, viewer, pattern, input) : [],
    wants("playlists")
      ? searchPlaylists(
          app,
          sql`(${playlists.title} ilike ${pattern} or ${playlists.description} ilike ${pattern})` as SQL,
          viewer,
          limit,
          offset,
        )
      : [],
  ]);

  return {
    tracks: await toTracks(app, trackRows, viewer),
    users: userRows.map((row) => toUser(app.config, row)),
    playlists: playlistRows,
  };
}

function searchTracks(app: App, viewer: ViewerId, pattern: string, input: SearchInput) {
  const { q, limit, offset } = input;
  // Each word may be the start of a longer one, so results appear while typing.
  const words = q.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const query = words.map((word) => `${word}:*`).join(" & ");
  const tag = normalizeTag(q);
  // One index answers each part. Joined with "or", they would all need a look at every track.
  const matches = (where: SQL) =>
    sql`(select ${tracks.id} from ${tracks} where ${where} limit ${MATCHES})`;
  const parts = [
    matches(sql`${tracks.title} ilike ${pattern}`),
    matches(
      sql`${tracks.userId} in (select ${users.id} from ${users} where ${users.displayName} ilike ${pattern})`,
    ),
  ];

  if (words.length > 0) {
    parts.push(matches(sql`${tracks.search} @@ to_tsquery('simple', ${query})`));
  }

  if (tag) {
    parts.push(matches(sql`${tracks.tags} @> array[${tag}]::text[]`));
  }

  const found = sql.join(parts, sql` union `);

  return app.db
    .select(trackWithUser)
    .from(tracks)
    .innerJoin(users, ownerJoin)
    .where(and(sql`${tracks.id} in (${found})`, listedTrack(viewer)))
    .orderBy(
      desc(
        sql`ts_rank(${tracks.search}, to_tsquery('simple', ${query})) + (case when ${tracks.title} ilike ${pattern} then 1 else 0 end)`,
      ),
      desc(tracks.likeCount),
      desc(tracks.id),
    )
    .limit(limit)
    .offset(offset);
}

function searchUsers(app: App, viewer: ViewerId, pattern: string, input: SearchInput) {
  return app.db
    .select()
    .from(users)
    .where(
      and(
        activeUser,
        notBlocked(viewer),
        sql`(${users.displayName} ilike ${pattern} or ${handleText} ilike ${pattern})`,
      ),
    )
    .orderBy(
      desc(sql`lower(${users.username}) = ${input.q.replace(/^@/, "").toLowerCase()}`),
      desc(users.followerCount),
      users.id,
    )
    .limit(input.limit)
    .offset(input.offset);
}
