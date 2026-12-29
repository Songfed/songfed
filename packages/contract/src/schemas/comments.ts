import { z } from "zod";

import { text } from "../text.ts";
import { Id, Timestamp } from "./common.ts";
import { User } from "./users.ts";

// Comments

export const Comment = z.object({
  id: Id,
  trackId: Id,
  parentId: Id.nullable().describe("Set for replies. Threads are one level deep."),
  user: User,
  text: z.string().describe("Plain text."),
  html: z.string().describe("Sanitized HTML, safe to render."),
  timestampMs: z.number().int().nullable().describe("Position in the track."),
  originalUrl: z.string().nullable(),
  canDelete: z.boolean().describe("True for the author, the track owner and moderators."),
  createdAt: Timestamp,
});

export const CommentCreate = z.object({
  text: z.string().trim().min(1, text("errors.writeSomething")).max(2000),
  timestampMs: z.number().int().min(0).nullable().default(null),
  parentId: Id.nullable().default(null),
});

export type Comment = z.infer<typeof Comment>;
export type CommentCreate = z.infer<typeof CommentCreate>;
