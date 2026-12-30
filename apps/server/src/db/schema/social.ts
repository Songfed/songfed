import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createdAt, id, time } from "./columns.ts";
import { users } from "./people.ts";
import { tracks } from "./tracks.ts";

export const follows = pgTable(
  "follows",
  {
    id: id(),
    followerId: uuid("follower_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    followeeId: uuid("followee_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accepted: boolean("accepted").notNull(),
    /** The Follow activity's id when it came from another server. */
    apId: text("ap_id"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("follows_pair").on(t.followerId, t.followeeId),
    index("follows_followee").on(t.followeeId, t.createdAt),
  ],
);

const reaction = () => ({
  id: id(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  trackId: uuid("track_id")
    .notNull()
    .references(() => tracks.id, { onDelete: "cascade" }),
  apId: text("ap_id"),
  createdAt: createdAt(),
});

export const likes = pgTable("likes", reaction(), (t) => [
  uniqueIndex("likes_pair").on(t.userId, t.trackId),
  index("likes_track").on(t.trackId, t.createdAt),
  index("likes_user").on(t.userId, t.createdAt),
]);

export const reposts = pgTable("reposts", reaction(), (t) => [
  uniqueIndex("reposts_pair").on(t.userId, t.trackId),
  index("reposts_track").on(t.trackId, t.createdAt),
  index("reposts_user").on(t.userId, t.createdAt),
]);

export const comments = pgTable(
  "comments",
  {
    id: id(),
    trackId: uuid("track_id")
      .notNull()
      .references(() => tracks.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    parentId: uuid("parent_id").references((): AnyPgColumn => comments.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    html: text("html").notNull(),
    timestampMs: integer("timestamp_ms"),
    apId: text("ap_id").unique(),
    url: text("url"),
    createdAt: createdAt(),
  },
  (t) => [
    index("comments_track").on(t.trackId, t.createdAt),
    index("comments_parent").on(t.parentId),
    index("comments_user").on(t.userId),
  ],
);

export const blocks = pgTable(
  "blocks",
  {
    id: id(),
    blockerId: uuid("blocker_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    blockedId: uuid("blocked_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("blocks_pair").on(t.blockerId, t.blockedId),
    index("blocks_blocked").on(t.blockedId),
  ],
);

/** Only the person who mutes knows about it, so it never leaves this server. */
export const mutes = pgTable(
  "mutes",
  {
    id: id(),
    muterId: uuid("muter_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    mutedId: uuid("muted_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("mutes_pair").on(t.muterId, t.mutedId),
    index("mutes_muted").on(t.mutedId),
    index("mutes_muter").on(t.muterId, t.createdAt),
  ],
);

export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type")
      .$type<
        "follow" | "follow_request" | "follow_accepted" | "like" | "repost" | "comment" | "reply"
      >()
      .notNull(),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    trackId: uuid("track_id").references(() => tracks.id, { onDelete: "cascade" }),
    commentId: uuid("comment_id").references(() => comments.id, { onDelete: "cascade" }),
    readAt: time("read_at"),
    createdAt: createdAt(),
  },
  (t) => [
    index("notifications_user").on(t.userId, t.createdAt),
    // These find what goes when a person, track or comment is deleted.
    index("notifications_actor").on(t.actorId),
    index("notifications_track").on(t.trackId),
    index("notifications_comment").on(t.commentId),
    index("notifications_unread")
      .on(t.userId)
      .where(sql`${t.readAt} is null`),
  ],
);
