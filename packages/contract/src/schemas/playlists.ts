import { z } from "zod";

import { text } from "../text.ts";
import { Id, Timestamp, Visibility } from "./common.ts";
import { Track } from "./tracks.ts";
import { User } from "./users.ts";

export const PlaylistKind = z.enum(["playlist", "album", "ep"]);

// Playlists

export const Playlist = z.object({
  id: Id,
  slug: z.string(),
  path: z.string().describe("Path in the web UI, e.g. `/@alice/sets/favourites`."),
  title: z.string(),
  description: z.string(),
  kind: PlaylistKind,
  visibility: Visibility,
  user: User,
  artworkUrl: z.string().nullable().describe("Falls back to the first track's artwork."),
  covers: z
    .array(
      z.object({
        id: Id,
        artworkUrl: z.string().nullable(),
        title: z.string(),
      }),
    )
    .max(4)
    .describe(
      "The first tracks, for drawing a cover. Empty when the playlist has its own artwork.",
    ),
  trackCount: z.number().int(),
  durationMs: z.number().int(),
  likes: z.number().int(),
  viewer: z.object({ liked: z.boolean() }).nullable().describe("null when signed out."),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});

export const PlaylistDetail = Playlist.extend({
  tracks: z.array(Track).describe("In order. Tracks that the viewer can't see are left out."),
});

export const PlaylistCreate = z.object({
  title: z.string().trim().min(1, text("errors.enterTitle")).max(200),
  description: z.string().trim().max(5000).default(""),
  kind: PlaylistKind.default("playlist"),
  visibility: Visibility.default("public"),
  trackIds: z.array(Id).max(500).default([]),
});

export const PlaylistUpdate = z
  .object({
    title: z.string().trim().min(1, text("errors.enterTitle")).max(200),
    description: z.string().trim().max(5000),
    kind: PlaylistKind,
    visibility: Visibility,
  })
  .partial();
export type PlaylistKind = z.infer<typeof PlaylistKind>;
export type Playlist = z.infer<typeof Playlist>;
export type PlaylistDetail = z.infer<typeof PlaylistDetail>;
export type PlaylistCreate = z.infer<typeof PlaylistCreate>;
export type PlaylistUpdate = z.infer<typeof PlaylistUpdate>;
