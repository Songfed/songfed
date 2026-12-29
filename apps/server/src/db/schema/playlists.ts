import { index, integer, pgTable, primaryKey, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { createdAt, id, time } from "./columns.ts";
import { users } from "./people.ts";
import { tracks } from "./tracks.ts";

export const playlists = pgTable(
  "playlists",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    kind: text("kind").$type<"playlist" | "album" | "ep">().notNull(),
    visibility: text("visibility").$type<"public" | "unlisted" | "private">().notNull(),
    artwork: text("artwork"),
    updatedAt: time("updated_at").notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("playlists_user_slug").on(t.userId, t.slug),
    index("playlists_user").on(t.userId, t.createdAt),
    index("playlists_find").using(
      "gin",
      t.title.op("gin_trgm_ops"),
      t.description.op("gin_trgm_ops"),
    ),
  ],
);

export const playlistTracks = pgTable(
  "playlist_tracks",
  {
    playlistId: uuid("playlist_id")
      .notNull()
      .references(() => playlists.id, { onDelete: "cascade" }),
    trackId: uuid("track_id")
      .notNull()
      .references(() => tracks.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.playlistId, t.trackId] }),
    index("playlist_tracks_track").on(t.trackId),
  ],
);

/** Only local: playlists don't federate. */
export const playlistLikes = pgTable(
  "playlist_likes",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    playlistId: uuid("playlist_id")
      .notNull()
      .references(() => playlists.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("playlist_likes_pair").on(t.userId, t.playlistId),
    index("playlist_likes_playlist").on(t.playlistId),
    index("playlist_likes_user").on(t.userId, t.createdAt),
  ],
);
