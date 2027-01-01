import { inArray, type SQL, sql } from "drizzle-orm";

import type { App } from "../../app.ts";
import { follows, mutes, reposts, tracks, users } from "../../db/schema/index.ts";
import { afterKeyset, encodeKeyset, type PageInput, paginate } from "../../lib/cursor.ts";
import {
  listedTrack,
  notMuted,
  toTracks,
  toUser,
  trackWithUser,
  type ViewerId,
} from "../../present/index.ts";
import { findUser } from "../users/find.ts";
import { ownerJoin } from "./find.ts";

/** Tracks and reposts by a set of people, newest first. */
async function listStream(
  app: App,
  people: SQL,
  viewer: ViewerId,
  { cursor, limit }: PageInput,
  only: SQL = sql`true`,
) {
  // Each half is limited on its own, so neither reads more rows than a page needs.
  const half = (kind: "track" | "repost") => {
    const [at, id, actor] =
      kind === "track"
        ? [sql`${tracks.publishedAt}`, sql`${tracks.id}`, sql`${tracks.userId}`]
        : [sql`${reposts.createdAt}`, sql`${reposts.id}`, sql`${reposts.userId}`];
    const source =
      kind === "track"
        ? sql`${tracks}`
        : sql`${reposts} join ${tracks} on ${tracks.id} = ${reposts.trackId}`;

    return sql`(select ${kind} as type, ${at} as at, ${id} as id, ${actor} as actor_id, ${tracks.id} as track_id
      from ${source} join ${users} on ${users.id} = ${tracks.userId}
      where ${actor} in (${people}) and ${at} is not null and ${listedTrack(viewer)} and ${only}
      ${kind === "repost" ? sql`and exists (select 1 from users r where r.id = ${actor} and r.suspended_at is null and r.deleted_at is null)` : sql``}
      ${cursor ? sql`and ${afterKeyset(cursor, at, id)}` : sql``}
      order by ${at} desc, ${id} desc limit ${limit + 1})`;
  };
  const rows = await app.db.execute<{
    type: "track" | "repost";
    at: string;
    id: string;
    actor_id: string;
    track_id: string;
  }>(
    sql`select * from (${half("track")} union all ${half("repost")}) s order by at desc, id desc limit ${limit + 1}`,
  );
  const { items, nextCursor } = paginate([...rows], limit, (row) =>
    encodeKeyset({ at: new Date(row.at), id: row.id }),
  );

  if (items.length === 0) {
    return { items: [], nextCursor: null };
  }

  const trackRows = await app.db
    .select(trackWithUser)
    .from(tracks)
    .innerJoin(users, ownerJoin)
    .where(
      inArray(
        tracks.id,
        items.map((row) => row.track_id),
      ),
    );
  const actors = await app.db
    .select()
    .from(users)
    .where(
      inArray(
        users.id,
        items.map((row) => row.actor_id),
      ),
    );
  const presented = new Map(
    (await toTracks(app, trackRows, viewer)).map((track) => [track.id, track]),
  );

  return {
    items: items.flatMap((row) => {
      const track = presented.get(row.track_id);
      const actor = actors.find((user) => user.id === row.actor_id);

      if (!track || !actor) {
        return [];
      }

      return [
        {
          id: `${row.type}:${row.id}`,
          type: row.type,
          at: new Date(row.at).toISOString(),
          actor: toUser(app.config, actor),
          track,
        },
      ];
    }),
    nextCursor,
  };
}

export const listFeed = (app: App, userId: string, page: PageInput) =>
  listStream(
    app,
    sql`select ${userId}::uuid union all select f.followee_id from ${follows} f where f.follower_id = ${userId} and f.accepted
      and not exists (select 1 from ${mutes} m where m.muter_id = ${userId} and m.muted_id = f.followee_id)`,
    userId,
    page,
    notMuted(userId),
  );
export async function listUserStream(app: App, ref: string, viewer: ViewerId, page: PageInput) {
  const person = await findUser(app, ref);

  return listStream(app, sql`select ${person.id}::uuid`, viewer, page);
}
