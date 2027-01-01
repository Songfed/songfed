import { eq, or } from "drizzle-orm";

import type { App } from "../app.ts";
import {
  blocks,
  comments,
  follows,
  likes,
  mutes,
  notifications,
  reposts,
  tracks,
  users,
} from "../db/schema/index.ts";
import type { UserRow } from "../present/index.ts";
import type { Ctx } from "./objects.ts";
import { failedStatus, signedLoader } from "./remote/loaders.ts";

/** Forgets a remote person whose account is gone. The row stays to refuse late activities. */
export async function eraseRemoteUser(app: App, user: UserRow) {
  if (!user.domain) {
    return;
  }

  await app.db.transaction(async (tx) => {
    for (const table of [comments, likes, reposts, tracks] as const) {
      await tx.delete(table).where(eq(table.userId, user.id));
    }

    await tx.delete(notifications).where(eq(notifications.actorId, user.id));
    await tx
      .delete(follows)
      .where(or(eq(follows.followerId, user.id), eq(follows.followeeId, user.id)));
    await tx.delete(blocks).where(or(eq(blocks.blockerId, user.id), eq(blocks.blockedId, user.id)));
    await tx.delete(mutes).where(eq(mutes.mutedId, user.id));
    await tx
      .update(users)
      .set({
        deletedAt: new Date(),
        displayName: "",
        bio: "",
        bioHtml: "",
        links: [],
        avatar: null,
        banner: null,
      })
      .where(eq(users.id, user.id));
  });
}

/**
 * After an inbox answered 410 Gone. That can be a passing mistake in the other
 * server's setup, and forgetting someone can't be undone, so ask for them first.
 */
export async function eraseIfGone(app: App, ctx: Ctx, ids: readonly URL[]) {
  for (const { href } of ids) {
    const [user] = await app.db.select().from(users).where(eq(users.apId, href));

    if (!user || user.deletedAt) {
      continue;
    }

    const load = await signedLoader(ctx);
    const status = await load(href).then(() => 200, failedStatus);

    if (status === 410) {
      await eraseRemoteUser(app, user);
    }
  }
}
