import { t } from "@app/i18n/node";
import { eq, or, sql } from "drizzle-orm";

import type { App } from "../../app.ts";
import {
  accounts,
  blocks,
  follows,
  history,
  likes,
  notifications,
  playlistLikes,
  playlists,
  plays,
  reposts,
  sessions,
  tracks,
  users,
} from "../../db/schema/index.ts";
import * as deliver from "../../federation/deliver/index.ts";
import { verifyPassword } from "../../lib/crypto.ts";
import { AppError } from "../../lib/errors.ts";

/**
 * Removes a local user's content and personal details. The row stays, so that
 * nobody can take over the name and other servers get 410 Gone.
 */
export async function eraseUser(app: App, userId: string) {
  await deliver.deleteActor(app, userId);
  await app.db.transaction(async (tx) => {
    const [user] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
    if (!user || user.deletedAt) return;
    const files = await tx.select().from(tracks).where(eq(tracks.userId, userId));
    const sets = await tx.select().from(playlists).where(eq(playlists.userId, userId));
    const keys = [
      user.avatar,
      user.banner,
      ...files.flatMap((t) => [t.artwork, t.streamKey, t.originalKey]),
      ...sets.map((p) => p.artwork),
    ].filter((key): key is string => key !== null && !/^https?:/.test(key));
    if (keys.length > 0) await app.jobs.add("delete-files", { keys }, { tx });

    await tx.execute(sql`delete from comments where user_id = ${userId}`);
    for (const table of [
      likes,
      reposts,
      history,
      playlistLikes,
      playlists,
      tracks,
      sessions,
      accounts,
      notifications,
    ] as const) {
      await tx.delete(table).where(eq(table.userId, userId));
    }
    await tx.delete(notifications).where(eq(notifications.actorId, userId));
    await tx
      .delete(follows)
      .where(or(eq(follows.followerId, userId), eq(follows.followeeId, userId)));
    await tx.delete(blocks).where(or(eq(blocks.blockerId, userId), eq(blocks.blockedId, userId)));
    await tx.delete(plays).where(eq(plays.listener, `user:${userId}`));
    await tx
      .update(users)
      .set({
        deletedAt: new Date(),
        displayName: "",
        bio: "",
        bioHtml: "",
        location: null,
        links: [],
        avatar: null,
        banner: null,
      })
      .where(eq(users.id, userId));
  });
}

export async function deleteMe(app: App, userId: string, password: string) {
  const [account] = await app.db.select().from(accounts).where(eq(accounts.userId, userId));
  if (!account || !(await verifyPassword(account.passwordHash, password))) {
    throw new AppError("validation_failed", t("errors.wrongPassword"), {
      fields: { password: t("errors.wrongPassword") },
    });
  }
  await eraseUser(app, userId);
}
