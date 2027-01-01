import { t } from "@app/i18n/node";
import { and, eq } from "drizzle-orm";

import type { App } from "../../app.ts";
import { likes, reposts } from "../../db/schema/index.ts";
import * as deliver from "../../federation/deliver/index.ts";
import { AppError } from "../../lib/errors.ts";
import { notify, withdraw } from "../notifications.ts";
import { findTrack, getTrack } from "../tracks/find.ts";
import { assertNotBlocked } from "./blocked.ts";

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
