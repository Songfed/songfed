import * as discover from "../../services/discover/index.ts";
import { findRemoteAccount } from "../../services/remote-account.ts";
import * as tracks from "../../services/tracks/index.ts";
import * as users from "../../services/users/index.ts";
import { resolve } from "./resolve.ts";
import type { HandlersOf } from "./types.ts";

export const discoverHandlers: HandlersOf<"discover"> = {
  getFeed: ({ app, viewer, query }) => tracks.listFeed(app, viewer.id, query),
  listLatestTracks: ({ app, viewer, query }) => discover.latest(app, viewer?.id ?? null, query),
  listTrendingTracks: ({ app, viewer, query }) => discover.trending(app, viewer?.id ?? null, query),
  listTrendingTags: ({ app, query }) => discover.trendingTags(app, query.limit),
  listSuggestedUsers: ({ app, viewer, query }) =>
    users.suggestUsers(app, viewer?.id ?? null, query.limit),
  search: ({ app, viewer, query, ip }) => {
    app.limiter.take(`search:${viewer?.id ?? ip}`, 120, 60);

    return discover.search(app, viewer?.id ?? null, query);
  },
  findRemoteAccount: ({ app, query, ip }) => {
    app.limiter.take(`remote-account:${ip}`, 20, 600);

    return findRemoteAccount(app, query.account);
  },
  resolve: async ({ app, viewer, query }) => {
    app.limiter.take(`resolve:${viewer.id}`, 30, 60);

    return resolve(app, query.q, viewer.id);
  },
};
