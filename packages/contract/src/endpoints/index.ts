import { authEndpoints } from "./auth.ts";
import { commentsEndpoints } from "./comments.ts";
import { discoverEndpoints } from "./discover.ts";
import { instanceEndpoints } from "./instance.ts";
import { meEndpoints } from "./me.ts";
import { moderationEndpoints } from "./moderation.ts";
import { playlistsEndpoints } from "./playlists.ts";
import { settingsEndpoints } from "./settings.ts";
import { tracksEndpoints } from "./tracks.ts";
import { usersEndpoints } from "./users.ts";

export type { Auth, Endpoint } from "./endpoint.ts";

/** Every endpoint of the API. The server, the web UI and openapi.json all come from this table. */
export const endpoints = {
  ...instanceEndpoints,
  ...authEndpoints,
  ...meEndpoints,
  ...discoverEndpoints,
  ...usersEndpoints,
  ...tracksEndpoints,
  ...commentsEndpoints,
  ...playlistsEndpoints,
  ...moderationEndpoints,
  ...settingsEndpoints,
} as const;

export type Endpoints = typeof endpoints;
/** The same endpoints by group, one file each. */
export type EndpointGroups = {
  instance: typeof instanceEndpoints;
  auth: typeof authEndpoints;
  me: typeof meEndpoints;
  discover: typeof discoverEndpoints;
  users: typeof usersEndpoints;
  tracks: typeof tracksEndpoints;
  comments: typeof commentsEndpoints;
  playlists: typeof playlistsEndpoints;
  moderation: typeof moderationEndpoints;
  settings: typeof settingsEndpoints;
};

export type EndpointName = keyof Endpoints;
export const API_PREFIX = "/api/v1";
