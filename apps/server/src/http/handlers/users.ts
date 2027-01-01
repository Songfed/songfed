import { queueBackfill } from "../../federation/remote/backfill.ts";
import * as mutes from "../../services/mutes.ts";
import * as playlists from "../../services/playlists/index.ts";
import * as social from "../../services/social/index.ts";
import * as tracks from "../../services/tracks/index.ts";
import * as users from "../../services/users/index.ts";
import { type HandlersOf, HOUR } from "./types.ts";

export const usersHandlers: HandlersOf<"users"> = {
  getUser: async ({ app, viewer, params }) => {
    // Nobody here may have followed them so far, so their server didn't send what is new.
    if (viewer) {
      const user = await users.findUser(app, params.ref);

      await queueBackfill(app, user);
      await users.queueLinkCheck(app, user);
    }

    return users.getProfile(app, params.ref, viewer?.id ?? null);
  },
  listUserStream: ({ app, viewer, params, query }) =>
    tracks.listUserStream(app, params.ref, viewer?.id ?? null, query),
  listUserTracks: ({ app, viewer, params, query }) =>
    tracks.listUserTracks(app, params.ref, viewer?.id ?? null, query),
  getUserTrack: ({ app, viewer, params }) =>
    tracks.getTrackBySlug(app, params.ref, params.slug, viewer?.id ?? null),
  listUserReposts: ({ app, viewer, params, query }) =>
    tracks.listReacted(app, params.ref, "reposts", viewer?.id ?? null, query),
  listUserLikes: ({ app, viewer, params, query }) =>
    tracks.listReacted(app, params.ref, "likes", viewer?.id ?? null, query),
  listUserPlaylists: ({ app, viewer, params, query }) =>
    playlists.listUserPlaylists(app, params.ref, viewer?.id ?? null, query),
  getUserPlaylist: ({ app, viewer, params }) =>
    playlists.getPlaylistBySlug(app, params.ref, params.slug, viewer?.id ?? null),
  listFollowers: ({ app, viewer, params, query }) =>
    users.listFollowers(app, params.ref, viewer?.id ?? null, query),
  listFollowing: ({ app, viewer, params, query }) =>
    users.listFollowing(app, params.ref, viewer?.id ?? null, query),
  follow: ({ app, viewer, params }) => {
    app.limiter.take(`follow:${viewer.id}`, 100, HOUR);

    return social.follow(app, viewer.id, params.ref);
  },
  unfollow: ({ app, viewer, params }) => social.unfollow(app, viewer.id, params.ref),
  block: ({ app, viewer, params }) => social.block(app, viewer.id, params.ref),
  unblock: ({ app, viewer, params }) => social.unblock(app, viewer.id, params.ref),
  mute: ({ app, viewer, params }) => mutes.mute(app, viewer.id, params.ref),
  unmute: ({ app, viewer, params }) => mutes.unmute(app, viewer.id, params.ref),
};
