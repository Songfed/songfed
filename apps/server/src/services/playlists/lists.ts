import { and, desc, eq, type SQL } from "drizzle-orm";

import type { App } from "../../app.ts";
import { playlists, playlistTracks, users } from "../../db/schema/index.ts";
import { afterKeyset, encodeKeyset, paginate } from "../../lib/cursor.ts";
import { activeUser, notBlocked, type ViewerId } from "../../present/index.ts";
import { findUser } from "../users/find.ts";
import { toPlaylists } from "./present.ts";

export async function listUserPlaylists(
  app: App,
  ref: string,
  viewer: ViewerId,
  { cursor, limit }: { cursor?: string; limit: number },
) {
  const owner = await findUser(app, ref);
  const rows = await app.db
    .select({ playlist: playlists, user: users, at: playlists.createdAt, id: playlists.id })
    .from(playlists)
    .innerJoin(users, eq(users.id, playlists.userId))
    .where(
      and(
        eq(playlists.userId, owner.id),
        owner.id === viewer
          ? undefined
          : and(eq(playlists.visibility, "public"), notBlocked(viewer)),
        afterKeyset(cursor, playlists.createdAt, playlists.id),
      ),
    )
    .orderBy(desc(playlists.createdAt), desc(playlists.id))
    .limit(limit + 1);
  const { items, nextCursor } = paginate(rows, limit, encodeKeyset);

  return { items: await toPlaylists(app, items, viewer), nextCursor };
}

export async function searchPlaylists(
  app: App,
  where: SQL,
  viewer: ViewerId,
  limit: number,
  offset: number,
) {
  const rows = await app.db
    .select({ playlist: playlists, user: users })
    .from(playlists)
    .innerJoin(users, eq(users.id, playlists.userId))
    .where(and(where, eq(playlists.visibility, "public"), activeUser, notBlocked(viewer)))
    .orderBy(desc(playlists.updatedAt))
    .limit(limit)
    .offset(offset);

  return toPlaylists(app, rows, viewer);
}

export async function listPlaylistsWithTrack(app: App, userId: string, trackId: string) {
  const rows = await app.db
    .select({ id: playlists.id })
    .from(playlistTracks)
    .innerJoin(playlists, eq(playlists.id, playlistTracks.playlistId))
    .where(and(eq(playlists.userId, userId), eq(playlistTracks.trackId, trackId)));

  return { playlistIds: rows.map((row) => row.id) };
}
