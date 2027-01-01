import { and, desc, eq } from "drizzle-orm";

import type { App } from "../../app.ts";
import { playlistLikes, playlists, users } from "../../db/schema/index.ts";
import { afterKeyset, encodeKeyset, paginate } from "../../lib/cursor.ts";
import { notFound } from "../../lib/errors.ts";
import { notBlocked } from "../../present/index.ts";
import { findPlaylist, viewablePlaylist } from "./find.ts";
import { toPlaylists } from "./present.ts";

export async function likePlaylist(app: App, id: string, userId: string, on: boolean) {
  const row = await findPlaylist(app, id, userId);

  if (on) {
    await app.db.insert(playlistLikes).values({ userId, playlistId: id }).onConflictDoNothing();
  } else {
    await app.db
      .delete(playlistLikes)
      .where(and(eq(playlistLikes.userId, userId), eq(playlistLikes.playlistId, id)));
  }

  const [playlist] = await toPlaylists(app, [row], userId);

  if (!playlist) {
    throw notFound("playlist");
  }

  return playlist;
}

export async function listLikedPlaylists(
  app: App,
  userId: string,
  { cursor, limit }: { cursor?: string; limit: number },
) {
  const rows = await app.db
    .select({ playlist: playlists, user: users, at: playlistLikes.createdAt, id: playlistLikes.id })
    .from(playlistLikes)
    .innerJoin(playlists, eq(playlists.id, playlistLikes.playlistId))
    .innerJoin(users, eq(users.id, playlists.userId))
    .where(
      and(
        eq(playlistLikes.userId, userId),
        viewablePlaylist(userId),
        notBlocked(userId),
        afterKeyset(cursor, playlistLikes.createdAt, playlistLikes.id),
      ),
    )
    .orderBy(desc(playlistLikes.createdAt), desc(playlistLikes.id))
    .limit(limit + 1);
  const { items, nextCursor } = paginate(rows, limit, encodeKeyset);

  return { items: await toPlaylists(app, items, userId), nextCursor };
}
