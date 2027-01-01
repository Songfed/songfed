import { and, asc, eq, type SQL, sql } from "drizzle-orm";

import type { App } from "../../app.ts";
import { playlists, playlistTracks, tracks, users } from "../../db/schema/index.ts";
import { notFound } from "../../lib/errors.ts";
import {
  activeUser,
  notBlocked,
  toTracks,
  trackWithUser,
  viewableTrack,
  type ViewerId,
} from "../../present/index.ts";
import { findUser } from "../users/find.ts";
import { type Row, toPlaylists } from "./present.ts";

export function viewablePlaylist(viewer: ViewerId) {
  const open = sql`(${playlists.visibility} <> 'private' and ${activeUser})`;

  return viewer ? sql`(${open} or ${playlists.userId} = ${viewer})` : open;
}

async function detail(app: App, where: SQL | undefined, viewer: ViewerId) {
  const [row] = await app.db
    .select({ playlist: playlists, user: users })
    .from(playlists)
    .innerJoin(users, eq(users.id, playlists.userId))
    .where(and(where, viewablePlaylist(viewer)));
  const [playlist] = row ? await toPlaylists(app, [row], viewer) : [];

  if (!playlist) {
    throw notFound("playlist");
  }

  const rows = await app.db
    .select(trackWithUser)
    .from(playlistTracks)
    .innerJoin(tracks, eq(tracks.id, playlistTracks.trackId))
    .innerJoin(users, eq(users.id, tracks.userId))
    .where(and(eq(playlistTracks.playlistId, playlist.id), viewableTrack(viewer)))
    .orderBy(asc(playlistTracks.position));

  return { ...playlist, tracks: await toTracks(app, rows, viewer) };
}

export const getPlaylist = (app: App, id: string, viewer: ViewerId) =>
  detail(app, eq(playlists.id, id), viewer);

export async function getPlaylistBySlug(app: App, ref: string, slug: string, viewer: ViewerId) {
  const owner = await findUser(app, ref);

  return detail(
    app,
    and(eq(playlists.userId, owner.id), eq(playlists.slug, slug.toLowerCase())),
    viewer,
  );
}

/** The playlist with its owner, or a 404 when this person can't see it. */
export async function findPlaylist(app: App, id: string, viewer: string): Promise<Row> {
  const [row] = await app.db
    .select({ playlist: playlists, user: users })
    .from(playlists)
    .innerJoin(users, eq(users.id, playlists.userId))
    .where(and(eq(playlists.id, id), viewablePlaylist(viewer), notBlocked(viewer)));

  if (!row) {
    throw notFound("playlist");
  }

  return row;
}
