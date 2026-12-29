import { authHandlers } from "./auth.ts";
import { commentsHandlers } from "./comments.ts";
import { discoverHandlers } from "./discover.ts";
import { instanceHandlers } from "./instance.ts";
import { meHandlers } from "./me.ts";
import { moderationHandlers } from "./moderation.ts";
import { playlistsHandlers } from "./playlists.ts";
import { settingsHandlers } from "./settings.ts";
import { tracksHandlers } from "./tracks.ts";
import type { Handlers } from "./types.ts";
import { usersHandlers } from "./users.ts";

export type { Input } from "./types.ts";

/** What the server does for each endpoint of the contract. */
export const handlers: Handlers = {
  ...instanceHandlers,
  ...authHandlers,
  ...meHandlers,
  ...discoverHandlers,
  ...usersHandlers,
  ...tracksHandlers,
  ...commentsHandlers,
  ...playlistsHandlers,
  ...moderationHandlers,
  ...settingsHandlers,
};
