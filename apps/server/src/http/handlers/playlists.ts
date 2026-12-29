import * as playlists from "../../services/playlists/index.ts";
import type { HandlersOf } from "./types.ts";

export const playlistsHandlers: HandlersOf<"playlists"> = {
  createPlaylist: ({ app, viewer, body }) => playlists.createPlaylist(app, viewer.id, body),
  getPlaylist: ({ app, viewer, params }) =>
    playlists.getPlaylist(app, params.id, viewer?.id ?? null),
  updatePlaylist: ({ app, viewer, params, body }) =>
    playlists.updatePlaylist(app, params.id, viewer.id, body),
  setPlaylistTracks: ({ app, viewer, params, body }) =>
    playlists.setPlaylistTracks(app, params.id, viewer.id, body.trackIds),
  addPlaylistTrack: ({ app, viewer, params }) =>
    playlists.addPlaylistTrack(app, params.id, viewer.id, params.trackId),
  removePlaylistTrack: ({ app, viewer, params }) =>
    playlists.removePlaylistTrack(app, params.id, viewer.id, params.trackId),
  setPlaylistArtwork: ({ app, viewer, params, file }) =>
    playlists.setPlaylistArtwork(app, params.id, viewer.id, file),
  deletePlaylist: ({ app, viewer, params }) => playlists.deletePlaylist(app, params.id, viewer),
  likePlaylist: ({ app, viewer, params }) =>
    playlists.likePlaylist(app, params.id, viewer.id, true),
  unlikePlaylist: ({ app, viewer, params }) =>
    playlists.likePlaylist(app, params.id, viewer.id, false),
  listLikedPlaylists: ({ app, viewer, query }) =>
    playlists.listLikedPlaylists(app, viewer.id, query),
  listPlaylistsWithTrack: ({ app, viewer, params }) =>
    playlists.listPlaylistsWithTrack(app, viewer.id, params.id),
};
