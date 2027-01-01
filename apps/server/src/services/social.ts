import { t } from "@app/i18n/node";
import { and, eq, or, sql } from "drizzle-orm";

import type { App } from "../app.ts";
import { blocks, follows, likes, notifications, reposts } from "../db/schema/index.ts";
import * as deliver from "../federation/deliver/index.ts";
import { AppError, notFound } from "../lib/errors.ts";
import type { UserRow } from "../present/index.ts";
import { notify, withdraw } from "./notifications.ts";
import { findTrack, getTrack } from "./tracks/find.ts";
import { findUser } from "./users/find.ts";
import { getProfile } from "./users/profile.ts";

/** Throws when either person blocks the other. */
export async function assertNotBlocked(app: App, a: string, b: string) {
  if (await isBlocked(app, a, b)) {
    throw new AppError("forbidden", t("errors.blockedBetween"));
  }
}

export async function isBlocked(app: App, a: string, b: string) {
  const [row] = await app.db
    .select({ id: blocks.id })
    .from(blocks)
    .where(
      or(
        and(eq(blocks.blockerId, a), eq(blocks.blockedId, b)),
        and(eq(blocks.blockerId, b), eq(blocks.blockedId, a)),
      ),
    )
    .limit(1);

  return row !== undefined;
}

export async function follow(app: App, userId: string, ref: string) {
  const target = await findUser(app, ref);

  if (target.id === userId) {
    throw new AppError("validation_failed", t("errors.followSelf"));
  }

  await assertNotBlocked(app, userId, target.id);
  // Remote servers answer with an Accept, even when they don't ask their user.
  const accepted = target.domain === null && !target.requiresFollowApproval;
  const [created] = await app.db
    .insert(follows)
    .values({ followerId: userId, followeeId: target.id, accepted })
    .onConflictDoNothing()
    .returning();

  if (created) {
    if (target.domain) {
      await deliver.follow(app, created, target);
    } else {
      await notify(app, {
        userId: target.id,
        actorId: userId,
        type: accepted ? "follow" : "follow_request",
      });
    }
  } else if (target.domain) {
    // Asking again helps when the first request was lost.
    const [waiting] = await app.db.select().from(follows).where(pair(userId, target.id));

    if (waiting && !waiting.accepted) {
      await deliver.follow(app, waiting, target);
    }
  }

  return getProfile(app, target.id, userId);
}

const pair = (followerId: string, followeeId: string) =>
  and(eq(follows.followerId, followerId), eq(follows.followeeId, followeeId));

export async function unfollow(app: App, userId: string, ref: string) {
  const target = await findUser(app, ref);

  await endFollow(app, userId, target);

  return getProfile(app, target.id, userId);
}

async function endFollow(app: App, userId: string, target: UserRow) {
  const [gone] = await app.db.delete(follows).where(pair(userId, target.id)).returning();

  if (!gone) {
    return;
  }

  if (target.domain) {
    await deliver.unfollow(app, gone, target);
  } else {
    for (const type of ["follow", "follow_request"] as const) {
      await withdraw(app, { userId: target.id, actorId: userId, type });
    }
  }
}

export async function answerFollowRequest(app: App, userId: string, ref: string, accept: boolean) {
  const follower = await findUser(app, ref);
  const waiting = and(pair(follower.id, userId), eq(follows.accepted, false));
  const [row] = accept
    ? await app.db.update(follows).set({ accepted: true }).where(waiting).returning()
    : await app.db.delete(follows).where(waiting).returning();

  if (!row) {
    throw notFound("followRequest");
  }

  await withdraw(app, { userId, actorId: follower.id, type: "follow_request" });

  if (follower.domain) {
    await deliver.answerFollow(app, userId, follower, row.apId, accept);
  } else if (accept) {
    await notify(app, { userId: follower.id, actorId: userId, type: "follow_accepted" });
  }
}

export async function block(app: App, userId: string, ref: string) {
  const target = await findUser(app, ref);

  if (target.id === userId) {
    throw new AppError("validation_failed", t("errors.blockSelf"));
  }

  const [created] = await app.db
    .insert(blocks)
    .values({ blockerId: userId, blockedId: target.id })
    .onConflictDoNothing()
    .returning();

  await endFollow(app, userId, target);
  const [followedMe] = await app.db.delete(follows).where(pair(target.id, userId)).returning();

  if (followedMe && target.domain) {
    await deliver.answerFollow(app, userId, target, followedMe.apId, false);
  }

  if (created && target.domain) {
    await deliver.block(app, created, target);
  }

  await app.db
    .delete(notifications)
    .where(and(eq(notifications.userId, userId), eq(notifications.actorId, target.id)));

  return getProfile(app, target.id, userId);
}

export async function unblock(app: App, userId: string, ref: string) {
  const target = await findUser(app, ref);
  const [gone] = await app.db
    .delete(blocks)
    .where(and(eq(blocks.blockerId, userId), eq(blocks.blockedId, target.id)))
    .returning();

  if (gone && target.domain) {
    await deliver.unblock(app, gone, target);
  }

  return getProfile(app, target.id, userId);
}

const TABLE = { like: likes, repost: reposts };

export async function react(app: App, userId: string, trackId: string, kind: "like" | "repost") {
  const { track, user: owner } = await findTrack(app, trackId, userId);

  await assertNotBlocked(app, userId, owner.id);

  if (kind === "repost" && track.visibility === "private") {
    throw new AppError("forbidden", t("errors.repostPrivate"));
  }

  const [created] = await app.db
    .insert(TABLE[kind])
    .values({ userId, trackId })
    .onConflictDoNothing()
    .returning();

  if (created) {
    await notify(app, { userId: owner.id, actorId: userId, type: kind, trackId });
    await deliver.react(app, kind, created, track, owner);
  }

  return getTrack(app, trackId, userId);
}

export async function unreact(app: App, userId: string, trackId: string, kind: "like" | "repost") {
  const { track, user: owner } = await findTrack(app, trackId, userId);
  const table = TABLE[kind];
  const [gone] = await app.db
    .delete(table)
    .where(and(eq(table.userId, userId), eq(table.trackId, trackId)))
    .returning();

  if (gone) {
    await withdraw(app, { userId: owner.id, actorId: userId, type: kind, trackId });
    await deliver.unreact(app, kind, gone, track, owner);
  }

  return getTrack(app, trackId, userId);
}

export const hasLocalFollower = async (app: App, userId: string) => {
  const [row] = await app.db.execute(
    sql`select 1 from ${follows} f join users u on u.id = f.follower_id where f.followee_id = ${userId} and f.accepted and u.domain is null limit 1`,
  );

  return row !== undefined;
};
