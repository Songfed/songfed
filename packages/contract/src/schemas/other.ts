import { z } from "zod";

import { Comment } from "./comments.ts";
import { Id, Timestamp } from "./common.ts";
import { Playlist } from "./playlists.ts";
import { Track } from "./tracks.ts";
import { Profile, User } from "./users.ts";

// Notifications, search, instance, moderation

export const Notification = z.object({
  id: Id,
  type: z.enum([
    "follow",
    "follow_request",
    "follow_accepted",
    "like",
    "repost",
    "comment",
    "reply",
  ]),
  actor: User,
  track: Track.nullable(),
  comment: Comment.nullable(),
  read: z.boolean(),
  createdAt: Timestamp,
});

export const SearchResults = z.object({
  tracks: z.array(Track),
  users: z.array(User),
  playlists: z.array(Playlist),
});

export const ResolveResult = z.discriminatedUnion("type", [
  z.object({ type: z.literal("user"), user: Profile }),
  z.object({ type: z.literal("track"), track: Track }),
]);

export const FollowImport = z.object({
  waiting: z.number().int().describe("Accounts that are still being looked up."),
  failed: z.array(z.string()).describe("Accounts that could not be followed."),
});

export const Instance = z.object({
  name: z.string(),
  description: z.string(),
  domain: z.string(),
  version: z.string(),
  contactEmail: z.string().nullable(),
  logoUrl: z.string().nullable().describe("A square PNG. null means the standard logo."),
  primaryColor: z
    .string()
    .nullable()
    .describe(
      "The colour of play buttons and progress, e.g. `#ff4a1c`. null means the standard one.",
    ),
  showName: z
    .boolean()
    .describe("False means that the top bar shows the logo without the server's name."),
  language: z.string().describe("The server's main language, e.g. `en`."),
  registrationOpen: z.boolean(),
  hasTerms: z
    .boolean()
    .describe("True when new people must accept the terms, see `GET /instance/policies/terms`."),
  emailEnabled: z.boolean().describe("False means that password reset by email is unavailable."),
  limits: z.object({
    audioBytes: z.number().int(),
    imageBytes: z.number().int(),
    audioTypes: z.array(z.string()).describe("For the file picker's `accept`."),
    imageTypes: z.array(z.string()),
    trackDurationSeconds: z.number().int(),
  }),
  stats: z.object({
    users: z.number().int(),
    tracks: z.number().int(),
    knownServers: z.number().int(),
  }),
});

export type Notification = z.infer<typeof Notification>;
export type SearchResults = z.infer<typeof SearchResults>;
export type ResolveResult = z.infer<typeof ResolveResult>;
export type FollowImport = z.infer<typeof FollowImport>;
export type Instance = z.infer<typeof Instance>;
