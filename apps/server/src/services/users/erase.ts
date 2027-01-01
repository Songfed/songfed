import { t } from "@app/i18n/node";
import { and, eq, isNull, or, sql } from "drizzle-orm";

import type { App } from "../../app.ts";
import type { Tx } from "../../db/index.ts";
import {
  accounts,
  blocks,
  comments,
  follows,
  history,
  likes,
  mutes,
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
import { trackColumns, type TrackRow } from "../../present/index.ts";
import { buryComments } from "../comments.ts";
import { dropFollowImport } from "../follow-lists.ts";

/** Tells other servers, then removes a local user. Their address answers 410 Gone from then on. */
export async function eraseUser(app: App, userId: string) {
  await deliver.deleteActor(app, userId);
  await eraseContent(app, userId);
}

/**
 * Removes the content and personal details of anyone, from here or from another server. The
 * row stays, so that nobody can take over the name and late activities are refused.
 */
export async function eraseContent(app: App, userId: string) {
  await app.db.transaction(async (tx) => {
    const [user] = await tx.select().from(users).where(eq(users.id, userId)).for("update");

    if (!user || user.deletedAt) {
      return;
    }

    const files = await tx.select().from(tracks).where(eq(tracks.userId, userId));
    const sets = await tx.select().from(playlists).where(eq(playlists.userId, userId));
    const keys = [
      user.avatar,
      user.banner,
      ...files.flatMap((t) => [t.artwork, t.streamKey, t.originalKey]),
      ...sets.map((p) => p.artwork),
    ].filter((key): key is string => key !== null && !/^https?:/.test(key));

    if (keys.length > 0) {
      await app.jobs.add("delete-files", { keys }, { tx });
    }

    // What others here wrote on their tracks, and in answer to them, goes too.
    await buryComments(
      tx,
      sql`c.track_id in (select t.id from ${tracks} t where t.user_id = ${userId})
        or c.parent_id in (select p.id from comments p where p.user_id = ${userId})`,
    );
    await planWithdrawals(app, tx, userId, files);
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
    await tx.delete(mutes).where(or(eq(mutes.muterId, userId), eq(mutes.mutedId, userId)));
    await dropFollowImport(tx, userId);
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

/** Other servers hear about the comments of others that go away with this person. */
async function planWithdrawals(app: App, tx: Tx, userId: string, own: TrackRow[]) {
  const byOthers = sql`${comments.userId} <> ${userId}`;

  for (const track of own) {
    await deliver.planWithdrawal(app, tx, track, byOthers);
  }

  const theirs = sql`${comments.parentId} in (select p.id from comments p where p.user_id = ${userId})`;
  const answered = await tx
    .selectDistinct({ id: comments.trackId })
    .from(comments)
    .where(and(theirs, byOthers, isNull(comments.apId)));

  for (const { id } of answered) {
    const [track] = await tx.select(trackColumns).from(tracks).where(eq(tracks.id, id));

    if (track && track.userId !== userId) {
      await deliver.planWithdrawal(app, tx, track, and(theirs, byOthers));
    }
  }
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
