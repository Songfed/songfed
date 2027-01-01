import type { License, ProfileLink } from "@app/contract";
import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { createdAt, id, time } from "./columns.ts";

/** A link on a profile. `verifiedAt` is when its page was last seen to link back. */
export type StoredLink = ProfileLink & { verifiedAt?: string; checkedAt?: string };

/** Local and remote people. `domain` is null for local ones. */
export const users = pgTable(
  "users",
  {
    id: id(),
    username: text("username").notNull(),
    domain: text("domain"),
    kind: text("kind").$type<"person" | "service" | "instance">().notNull().default("person"),
    displayName: text("display_name").notNull().default(""),
    bio: text("bio").notNull().default(""),
    bioHtml: text("bio_html").notNull().default(""),
    location: text("location"),
    links: jsonb("links").$type<StoredLink[]>().notNull().default([]),
    /** A storage key for local users, a URL for remote ones. */
    avatar: text("avatar"),
    banner: text("banner"),
    /** Kept by a database trigger. */
    followerCount: integer("follower_count").notNull().default(0),
    requiresFollowApproval: boolean("requires_follow_approval").notNull().default(false),
    createdAt: createdAt(),
    suspendedAt: time("suspended_at"),
    suspendedByDomain: boolean("suspended_by_domain").notNull().default(false),
    deletedAt: time("deleted_at"),
    // Remote only
    apId: text("ap_id").unique(),
    url: text("url"),
    inbox: text("inbox"),
    sharedInbox: text("shared_inbox"),
    outbox: text("outbox"),
    fetchedAt: time("fetched_at"),
    backfilledAt: time("backfilled_at"),
  },
  (t) => [
    uniqueIndex("users_local_username")
      .on(t.username)
      .where(sql`${t.domain} is null`),
    uniqueIndex("users_remote_handle")
      .on(t.username, t.domain)
      .where(sql`${t.domain} is not null`),
    index("users_domain").on(t.domain),
    index("users_handle").on(sql`lower(${t.username})`, t.domain),
    index("users_popular").on(t.followerCount.desc().nullsFirst(), t.createdAt),
    index("users_find").using(
      "gin",
      t.displayName.op("gin_trgm_ops"),
      sql`(${t.username} || coalesce('@' || ${t.domain}, '')) gin_trgm_ops`,
    ),
  ],
);

/** What only this server knows about a local user. */
export const accounts = pgTable(
  "accounts",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    emailVerifiedAt: time("email_verified_at"),
    passwordHash: text("password_hash").notNull(),
    role: text("role").$type<"user" | "moderator" | "admin">().notNull().default("user"),
    defaultLicense: text("default_license")
      .$type<License>()
      .notNull()
      .default("all-rights-reserved"),
    /** For emails, and for signing in on another device. */
    language: text("language"),
    /** Null when there were no terms at sign-up, or when an admin made the account. */
    termsAcceptedAt: time("terms_accepted_at"),
  },
  (t) => [uniqueIndex("accounts_email").on(sql`lower(${t.email})`)],
);

export const userKeys = pgTable(
  "user_keys",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<"RSASSA-PKCS1-v1_5" | "Ed25519">().notNull(),
    privateKey: jsonb("private_key").$type<JsonWebKey>().notNull(),
    publicKey: jsonb("public_key").$type<JsonWebKey>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.type] })],
);

export const sessions = pgTable(
  "sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: time("expires_at").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user").on(t.userId), index("sessions_expiry").on(t.expiresAt)],
);

/** Single-use links sent by email. */
export const emailTokens = pgTable(
  "email_tokens",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    purpose: text("purpose").$type<"verify" | "reset">().notNull(),
    email: text("email").notNull(),
    expiresAt: time("expires_at").notNull(),
  },
  (t) => [index("email_tokens_user").on(t.userId)],
);
