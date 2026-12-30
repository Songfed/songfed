import { z } from "zod";

import { text } from "../text.ts";
import { Id, License, Timestamp } from "./common.ts";

export const Username = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{2,30}$/, text("errors.useValidUsername"));
export const Password = z
  .string()
  .min(10, text("errors.passwordShort"))
  .max(200, text("errors.passwordLong"));

// Users

export const User = z.object({
  id: Id,
  username: z.string().describe("Without the server, e.g. `alice`."),
  domain: z.string().nullable().describe("null for accounts on this server."),
  handle: z.string().describe("`alice` for local, `bob@other.example` for remote."),
  displayName: z.string().describe("Never empty; falls back to the username."),
  avatarUrl: z.string().nullable(),
  isLocal: z.boolean(),
  path: z.string().describe("Path in the web UI, e.g. `/@alice`."),
  originalUrl: z.string().nullable().describe("Profile page on the origin server, remote only."),
});

export const FollowState = z.enum(["none", "requested", "following"]);
export const ProfileLink = z.object({
  label: z.string().trim().min(1).max(50),
  url: z.url({ protocol: /^https?$/ }).max(500),
});

export const ShownLink = ProfileLink.extend({
  verifiedAt: Timestamp.nullable().describe(
    'When its page was last seen to link back to this profile with rel="me". null: not verified.',
  ),
});

export const Profile = User.extend({
  bio: z.string().describe("Plain text."),
  bioHtml: z.string().describe("Sanitized HTML, safe to render."),
  bannerUrl: z.string().nullable(),
  location: z.string().nullable(),
  links: z.array(ShownLink),
  requiresFollowApproval: z.boolean(),
  createdAt: Timestamp,
  counts: z.object({
    tracks: z.number().int(),
    playlists: z.number().int(),
    followers: z.number().int(),
    following: z.number().int(),
  }),
  viewer: z
    .object({
      isSelf: z.boolean(),
      follow: FollowState,
      followsYou: z.boolean(),
      blocking: z.boolean(),
      muting: z.boolean(),
    })
    .nullable()
    .describe("null when signed out."),
});

export const Me = Profile.extend({
  email: z.string(),
  emailVerified: z.boolean(),
  role: z.enum(["user", "moderator", "admin"]),
  unreadNotifications: z.number().int().describe("Counts to 100, which means 100 or more."),
  pendingFollowRequests: z.number().int(),
  defaultLicense: License,
  language: z
    .string()
    .nullable()
    .describe("Language of emails and of the web UI, e.g. `en`. null: the server's own."),
});

export type User = z.infer<typeof User>;
export type FollowState = z.infer<typeof FollowState>;
export type ProfileLink = z.infer<typeof ProfileLink>;
export type ShownLink = z.infer<typeof ShownLink>;
export type Profile = z.infer<typeof Profile>;
export type Me = z.infer<typeof Me>;
