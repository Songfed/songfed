import type { Handlers } from "../context.ts";
import { accountsHandlers } from "./accounts.ts";
import { commentsHandlers } from "./comments.ts";
import { likesHandlers } from "./likes.ts";
import { meHandlers } from "./me.ts";
import { moderationHandlers } from "./moderation.ts";
import { peopleHandlers } from "./people.ts";
import { playlistsHandlers } from "./playlists.ts";
import { policiesHandlers } from "./policies.ts";
import { settingsHandlers } from "./settings.ts";
import { statisticsHandlers } from "./statistics.ts";
import { streamsHandlers } from "./streams.ts";
import { tracksHandlers } from "./tracks.ts";

export const handlers: Handlers = {
  ...accountsHandlers,
  ...meHandlers,
  ...peopleHandlers,
  ...statisticsHandlers,
  ...streamsHandlers,
  ...tracksHandlers,
  ...likesHandlers,
  ...commentsHandlers,
  ...playlistsHandlers,
  ...moderationHandlers,
  ...policiesHandlers,
  ...settingsHandlers,
};
