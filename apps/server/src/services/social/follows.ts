import { t } from "@app/i18n/node";
import { and, eq, sql } from "drizzle-orm";

import type { App } from "../../app.ts";
import { follows } from "../../db/schema/index.ts";
import * as deliver from "../../federation/deliver/index.ts";
import { AppError, notFound } from "../../lib/errors.ts";
import type { UserRow } from "../../present/index.ts";
import { notify, withdraw } from "../notifications.ts";
import { findUser } from "../users/find.ts";
import { getProfile } from "../users/profile.ts";
import { assertNotBlocked } from "./blocked.ts";

/** The row that says that one person follows another. */
export const pair = (followerId: string, followeeId: string) =>
  and(eq(follows.followerId, followerId), eq(follows.followeeId, followeeId));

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

export async function unfollow(app: App, userId: string, ref: string) {
  const target = await findUser(app, ref);

  await endFollow(app, userId, target);

  return getProfile(app, target.id, userId);
}

export async function endFollow(app: App, userId: string, target: UserRow) {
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

export const hasLocalFollower = async (app: App, userId: string) => {
  const [row] = await app.db.execute(
    sql`select 1 from ${follows} f join users u on u.id = f.follower_id where f.followee_id = ${userId} and f.accepted and u.domain is null limit 1`,
  );

  return row !== undefined;
};
