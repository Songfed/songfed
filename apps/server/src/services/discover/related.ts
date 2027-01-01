import { and, desc, ne, type SQL, sql } from "drizzle-orm";

import type { App } from "../../app.ts";
import { tracks, users } from "../../db/schema/index.ts";
import {
  listedTrack,
  notMuted,
  toTracks,
  trackWithUser,
  type ViewerId,
} from "../../present/index.ts";
import { findTrack, ownerJoin } from "../tracks/find.ts";

/** How many of the newest tracks of each kind are compared. */
const CANDIDATES = 200;

export async function related(app: App, id: string, viewer: ViewerId, limit: number) {
  const { track } = await findTrack(app, id, viewer);
  const tags = sql`${`{${track.tags.map((tag) => JSON.stringify(tag)).join(",")}}`}::text[]`;
  const genre = (track.genre ?? "").toLowerCase();
  // Each part finds its rows through an index, so this doesn't grow with the number of tracks.
  const newest = (where: SQL = sql`true`) =>
    sql`(select ${tracks.id} from ${tracks} where ${tracks.visibility} = 'public' and ${tracks.state} = 'ready' and ${tracks.publishedAt} is not null and ${where} order by ${tracks.publishedAt} desc limit ${CANDIDATES})`;
  const parts = [newest(), newest(sql`${tracks.userId} = ${track.userId}`)];

  if (track.tags.length > 0) {
    parts.push(newest(sql`${tracks.tags} && ${tags}`));
  }

  if (genre) {
    parts.push(newest(sql`lower(${tracks.genre}) = ${genre}`));
  }

  const candidates = sql.join(parts, sql` union `);
  const shared = sql`cardinality(array(select unnest(${tracks.tags}) intersect select unnest(${tags})))`;
  const rows = await app.db
    .select(trackWithUser)
    .from(tracks)
    .innerJoin(users, ownerJoin)
    .where(
      and(
        sql`${tracks.id} in (${candidates})`,
        listedTrack(viewer),
        notMuted(viewer),
        ne(tracks.id, id),
      ),
    )
    .orderBy(
      desc(
        sql`3 * ${shared} + (case when lower(${tracks.genre}) = ${genre} then 2 else 0 end) + (case when ${tracks.userId} = ${track.userId} then 2 else 0 end)`,
      ),
      desc(tracks.publishedAt),
    )
    .limit(limit);

  return { items: await toTracks(app, rows, viewer) };
}
