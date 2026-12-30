import type { License } from "@app/contract";
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createdAt, id, time, tsvector } from "./columns.ts";
import { users } from "./people.ts";

export const tracks = pgTable(
  "tracks",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    descriptionHtml: text("description_html").notNull().default(""),
    genre: text("genre"),
    tags: text("tags").array().notNull().default([]),
    license: text("license").$type<License>().notNull().default("all-rights-reserved"),
    visibility: text("visibility").$type<"public" | "unlisted" | "private">().notNull(),
    downloadable: boolean("downloadable").notNull().default(false),
    state: text("state").$type<"processing" | "ready" | "failed">().notNull(),
    processingError: text("processing_error"),
    durationMs: integer("duration_ms"),
    waveform: smallint("waveform").array(),
    /** A storage key for local tracks, a URL for remote ones. */
    artwork: text("artwork"),
    // Local files
    streamKey: text("stream_key"),
    originalKey: text("original_key"),
    originalName: text("original_name"),
    originalType: text("original_type"),
    bytes: bigint("bytes", { mode: "number" }).notNull().default(0),
    // Remote only
    apId: text("ap_id").unique(),
    url: text("url"),
    remoteAudioUrl: text("remote_audio_url"),
    remoteAudioType: text("remote_audio_type"),
    // Counters, kept by database triggers (plays is updated by the API)
    playCount: integer("play_count").notNull().default(0),
    likeCount: integer("like_count").notNull().default(0),
    repostCount: integer("repost_count").notNull().default(0),
    commentCount: integer("comment_count").notNull().default(0),
    publishedAt: time("published_at"),
    /** When a Create was last sent to followers; null when they don't have it. */
    announcedAt: time("announced_at"),
    updatedAt: time("updated_at").notNull().defaultNow(),
    createdAt: createdAt(),
    search: tsvector("search").generatedAlwaysAs(
      sql`setweight(to_tsvector('simple', title), 'A') || setweight(to_tsvector('simple', coalesce(genre, '')), 'B') || setweight(to_tsvector('simple', description), 'C')`,
    ),
  },
  (t) => [
    uniqueIndex("tracks_user_slug").on(t.userId, t.slug),
    index("tracks_user_published").on(t.userId, t.publishedAt),
    index("tracks_public")
      .on(t.publishedAt, t.id)
      .where(sql`${t.visibility} = 'public' and ${t.state} = 'ready'`),
    index("tracks_genre")
      .on(sql`lower(${t.genre})`, t.publishedAt, t.id)
      .where(sql`${t.visibility} = 'public' and ${t.state} = 'ready'`),
    index("tracks_title").using("gin", t.title.op("gin_trgm_ops")),
    index("tracks_tags").using("gin", t.tags),
    index("tracks_search").using("gin", t.search),
  ],
);

/** Recent plays, only to avoid counting the same listener twice. Pruned daily. */
export const plays = pgTable(
  "plays",
  {
    trackId: uuid("track_id")
      .notNull()
      .references(() => tracks.id, { onDelete: "cascade" }),
    listener: text("listener").notNull(),
    playedAt: time("played_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.trackId, t.listener] }), index("plays_time").on(t.playedAt)],
);

/**
 * How often each local track was played on each day, in UTC. Kept for good, so it says nothing
 * about who listened. Days without plays have no row.
 */
export const trackDays = pgTable(
  "track_days",
  {
    trackId: uuid("track_id")
      .notNull()
      .references(() => tracks.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    plays: integer("plays").notNull(),
  },
  (t) => [primaryKey({ columns: [t.trackId, t.day] })],
);

export const history = pgTable(
  "history",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    trackId: uuid("track_id")
      .notNull()
      .references(() => tracks.id, { onDelete: "cascade" }),
    playedAt: time("played_at").notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.trackId] }),
    index("history_time").on(t.userId, t.playedAt),
    index("history_track").on(t.trackId),
  ],
);
