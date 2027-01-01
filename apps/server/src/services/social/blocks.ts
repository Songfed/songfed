import { t } from "@app/i18n/node";
import { and, eq } from "drizzle-orm";

import type { App } from "../../app.ts";
import { blocks, follows, notifications } from "../../db/schema/index.ts";
import * as deliver from "../../federation/deliver/index.ts";
import { AppError } from "../../lib/errors.ts";
import { findUser } from "../users/find.ts";
import { getProfile } from "../users/profile.ts";
import { endFollow, pair } from "./follows.ts";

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
