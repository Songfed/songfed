import { index, pgTable, text, uuid } from "drizzle-orm/pg-core";

import { createdAt, id, time } from "./columns.ts";
import { users } from "./people.ts";
import { comments } from "./social.ts";
import { tracks } from "./tracks.ts";

export const reports = pgTable(
  "reports",
  {
    id: id(),
    reporterId: uuid("reporter_id").references(() => users.id, { onDelete: "set null" }),
    targetType: text("target_type").$type<"user" | "track" | "comment">().notNull(),
    targetUserId: uuid("target_user_id").references(() => users.id, { onDelete: "cascade" }),
    trackId: uuid("track_id").references(() => tracks.id, { onDelete: "set null" }),
    commentId: uuid("comment_id").references(() => comments.id, { onDelete: "set null" }),
    reason: text("reason").notNull(),
    details: text("details").notNull().default(""),
    status: text("status").$type<"open" | "resolved" | "dismissed">().notNull().default("open"),
    createdAt: createdAt(),
  },
  (t) => [
    index("reports_status").on(t.status, t.createdAt),
    index("reports_target").on(t.targetUserId),
    index("reports_track").on(t.trackId),
    index("reports_comment").on(t.commentId),
  ],
);

export const domainBlocks = pgTable("domain_blocks", {
  domain: text("domain").primaryKey(),
  reason: text("reason").notNull().default(""),
  createdAt: createdAt(),
});

/** Ids of deleted local tracks and comments, so that they answer 410 Gone. */
export const tombstones = pgTable("tombstones", {
  id: uuid("id").primaryKey(),
  type: text("type").$type<"track" | "comment">().notNull(),
  deletedAt: time("deleted_at").notNull().defaultNow(),
});
