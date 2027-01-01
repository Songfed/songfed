import { z } from "zod";

import { text } from "../text.ts";
import { Id, License, Timestamp, Visibility } from "./common.ts";
import { User } from "./users.ts";

export const TrackState = z
  .enum(["processing", "ready", "failed"])
  .describe("Poll GET /tracks/{id} while processing.");

const Tag = z
  .string()
  .trim()
  .transform((s) => s.replace(/^#/, "").toLowerCase())
  .pipe(z.string().regex(/^[\p{L}\p{N}_]{1,50}$/u, text("errors.tagLetters")));

export const TagList = z
  .array(Tag)
  .max(20, text("errors.tooManyTags"))
  .transform((tags) => [...new Set(tags)]);

// Tracks

export const Track = z.object({
  id: Id,
  slug: z.string().describe("Unique per user, remote tracks included."),
  path: z.string().describe("Path in the web UI, e.g. `/@alice/night-drive`."),
  title: z.string(),
  description: z.string().describe("Plain text."),
  descriptionHtml: z.string().describe("Sanitized HTML, safe to render."),
  user: User,
  artworkUrl: z.string().nullable(),
  durationMs: z.number().int().nullable().describe("null until processed."),
  waveform: z
    .array(z.number().int().min(0).max(100))
    .nullable()
    .describe("500 peaks from 0 to 100. null until processed, or if unknown for a remote track."),
  streamUrl: z
    .string()
    .nullable()
    .describe("Supports Range. Absolute. null until ready. On another host for remote tracks."),
  downloadUrl: z.string().nullable().describe("Original file, when the owner allows downloads."),
  genre: z.string().nullable(),
  tags: z.array(z.string()),
  license: License,
  visibility: Visibility,
  state: TrackState,
  processingError: z.string().nullable().describe("Only set for the owner when failed."),
  downloadable: z.boolean(),
  isLocal: z.boolean(),
  originDomain: z.string().describe("Server that the track comes from."),
  originalUrl: z.string().nullable().describe("Page on the origin server, remote only."),
  counts: z.object({
    plays: z.number().int().describe("Plays on this server."),
    likes: z.number().int(),
    reposts: z.number().int(),
    comments: z.number().int(),
  }),
  viewer: z
    .object({ liked: z.boolean(), reposted: z.boolean(), isOwner: z.boolean() })
    .nullable()
    .describe("null when signed out."),
  publishedAt: Timestamp.nullable().describe("null until first made public or unlisted."),
  createdAt: Timestamp,
});

export const TrackUpdate = z
  .object({
    title: z.string().trim().min(1, text("errors.enterTitle")).max(200),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u, text("errors.addressLetters"))
      .max(120),
    description: z.string().trim().max(5000),
    genre: z.string().trim().max(50).nullable(),
    tags: TagList,
    license: License,
    visibility: Visibility,
    downloadable: z.boolean(),
  })
  .partial();

export const FeedItem = z.object({
  id: z.string().describe("Stable key for lists."),
  type: z.enum(["track", "repost"]),
  actor: User.describe("Who posted or reposted."),
  at: Timestamp,
  track: Track,
});

export const HistoryItem = z.object({ playedAt: Timestamp, track: Track });
export type TrackState = z.infer<typeof TrackState>;
export type Track = z.infer<typeof Track>;
export type TrackUpdate = z.infer<typeof TrackUpdate>;
export type FeedItem = z.infer<typeof FeedItem>;
export type HistoryItem = z.infer<typeof HistoryItem>;
