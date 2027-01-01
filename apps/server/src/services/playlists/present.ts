import { and, eq, inArray, sql } from "drizzle-orm";

import type { App } from "../../app.ts";
import { playlistLikes, playlistTracks, tracks, users } from "../../db/schema/index.ts";
import {
  imageUrl,
  type PlaylistRow,
  toUser,
  userPath,
  type UserRow,
  viewableTrack,
  type ViewerId,
} from "../../present/index.ts";

export type Row = { playlist: PlaylistRow; user: UserRow };

export async function toPlaylists(app: App, rows: Row[], viewer: ViewerId) {
  if (rows.length === 0) {
    return [];
  }

  const totals = await app.db
    .select({
      id: playlistTracks.playlistId,
      count: sql<number>`count(*)::int`,
      duration: sql<string>`coalesce(sum(${tracks.durationMs}), 0)`,
      artwork: sql<
        string | null
      >`(array_agg(${tracks.artwork} order by ${playlistTracks.position}) filter (where ${tracks.artwork} is not null))[1]`,
      covers: sql<
        { id: string; title: string; artwork: string | null }[]
      >`to_json((array_agg(json_build_object('id', ${tracks.id}, 'title', ${tracks.title}, 'artwork', ${tracks.artwork}) order by ${playlistTracks.position}))[1:4])`,
    })
    .from(playlistTracks)
    .innerJoin(tracks, eq(tracks.id, playlistTracks.trackId))
    .innerJoin(users, eq(users.id, tracks.userId))
    .where(
      and(
        inArray(
          playlistTracks.playlistId,
          rows.map((row) => row.playlist.id),
        ),
        viewableTrack(viewer),
      ),
    )
    .groupBy(playlistTracks.playlistId);
  const likes = await app.db
    .select({
      id: playlistLikes.playlistId,
      count: sql<number>`count(*)::int`,
      mine: sql<boolean>`coalesce(bool_or(${playlistLikes.userId} = ${viewer}::uuid), false)`,
    })
    .from(playlistLikes)
    .where(
      inArray(
        playlistLikes.playlistId,
        rows.map((row) => row.playlist.id),
      ),
    )
    .groupBy(playlistLikes.playlistId);

  return rows.map(({ playlist, user }) => {
    const total = totals.find((row) => row.id === playlist.id);
    const like = likes.find((row) => row.id === playlist.id);

    return {
      id: playlist.id,
      slug: playlist.slug,
      path: `${userPath(user)}/sets/${encodeURIComponent(playlist.slug)}`,
      title: playlist.title,
      description: playlist.description,
      kind: playlist.kind,
      visibility: playlist.visibility,
      user: toUser(app.config, user),
      artworkUrl: imageUrl(app.config, playlist.artwork ?? total?.artwork ?? null),
      covers: playlist.artwork
        ? []
        : (total?.covers ?? []).map((cover) => ({
            id: cover.id,
            artworkUrl: imageUrl(app.config, cover.artwork),
            title: cover.title,
          })),
      trackCount: total?.count ?? 0,
      durationMs: Number(total?.duration ?? 0),
      likes: like?.count ?? 0,
      viewer: viewer ? { liked: like?.mine ?? false } : null,
      createdAt: playlist.createdAt.toISOString(),
      updatedAt: playlist.updatedAt.toISOString(),
    };
  });
}
