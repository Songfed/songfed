import { z } from "zod";

import { Comment } from "./comments.ts";
import { Id, Timestamp } from "./common.ts";
import { Track } from "./tracks.ts";
import { User } from "./users.ts";

export const ReportCreate = z.object({
  targetType: z.enum(["user", "track", "comment"]),
  targetId: Id,
  reason: z.enum(["spam", "copyright", "abuse", "illegal", "other"]),
  details: z.string().trim().max(2000).default(""),
});

export const Report = z.object({
  id: Id,
  reporter: User.nullable().describe("null when the reporter's account is gone."),
  targetType: z.enum(["user", "track", "comment"]),
  targetUser: User.nullable(),
  track: Track.nullable(),
  comment: Comment.nullable(),
  reason: z.string(),
  details: z.string(),
  status: z.enum(["open", "resolved", "dismissed"]),
  createdAt: Timestamp,
});

export const DomainBlock = z.object({
  domain: z.string(),
  reason: z.string(),
  createdAt: Timestamp,
});

export type ReportCreate = z.infer<typeof ReportCreate>;
export type Report = z.infer<typeof Report>;
export type DomainBlock = z.infer<typeof DomainBlock>;
