import { eq, or } from "drizzle-orm";

import type { App } from "../app.ts";
import {
  blocks,
  comments,
  follows,
  likes,
  notifications,
  reposts,
  tracks,
  users,
} from "../db/schema/index.ts";
import type { UserRow } from "../present/index.ts";

/** Forgets a remote person whose account is gone. The row stays to refuse late activities. */
export async function eraseRemoteUser(app: App, user: UserRow) {
  if (!user.domain) return;
  await app.db.transaction(async (tx) => {
    for (const table of [comments, likes, reposts, tracks] as const) {
      await tx.delete(table).where(eq(table.userId, user.id));
    }
    await tx.delete(notifications).where(eq(notifications.actorId, user.id));
    await tx
      .delete(follows)
      .where(or(eq(follows.followerId, user.id), eq(follows.followeeId, user.id)));
    await tx.delete(blocks).where(or(eq(blocks.blockerId, user.id), eq(blocks.blockedId, user.id)));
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
