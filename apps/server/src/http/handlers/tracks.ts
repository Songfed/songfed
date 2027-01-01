import * as discover from "../../services/discover/index.ts";
import * as social from "../../services/social/index.ts";
import * as tracks from "../../services/tracks/index.ts";
import * as users from "../../services/users/index.ts";
import { type HandlersOf, HOUR } from "./types.ts";

export const tracksHandlers: HandlersOf<"tracks"> = {
  uploadTrack: ({ app, viewer, query, file }) =>
    tracks.createTrack(app, viewer.id, file, query.filename),
  getTrack: ({ app, viewer, params }) => tracks.getTrack(app, params.id, viewer?.id ?? null),
  updateTrack: ({ app, viewer, params, body }) =>
    tracks.updateTrack(app, params.id, viewer.id, body),
  deleteTrack: ({ app, viewer, params }) => tracks.deleteTrack(app, params.id, viewer),
  setTrackArtwork: ({ app, viewer, params, file }) =>
    tracks.setTrackArtwork(app, params.id, viewer.id, file),
  deleteTrackArtwork: ({ app, viewer, params }) =>
    tracks.setTrackArtwork(app, params.id, viewer.id, null),
  recordPlay: ({ app, viewer, params, listener, ip }) => {
    app.limiter.take(`play:${listener}`, 60, 60);

    // A new browser name makes a new listener, so also count by address.
    if (!viewer) {
      app.limiter.take(`play-ip:${ip}`, 300, HOUR);
    }

    return tracks.recordPlay(app, params.id, viewer?.id ?? null, listener);
  },
  listRelatedTracks: ({ app, viewer, params, query }) =>
    discover.related(app, params.id, viewer?.id ?? null, query.limit),
  like: ({ app, viewer, params }) => social.react(app, viewer.id, params.id, "like"),
  unlike: ({ app, viewer, params }) => social.unreact(app, viewer.id, params.id, "like"),
  repost: ({ app, viewer, params }) => social.react(app, viewer.id, params.id, "repost"),
  unrepost: ({ app, viewer, params }) => social.unreact(app, viewer.id, params.id, "repost"),
  listLikers: async ({ app, viewer, params, query }) => {
    await tracks.findTrack(app, params.id, viewer?.id ?? null);

    return users.listReactors(app, params.id, "likes", viewer?.id ?? null, query);
  },
  listReposters: async ({ app, viewer, params, query }) => {
    await tracks.findTrack(app, params.id, viewer?.id ?? null);

    return users.listReactors(app, params.id, "reposts", viewer?.id ?? null, query);
  },
};
