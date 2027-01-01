import { type Accept, type Block, Follow, type Reject } from "@fedify/vocab";
import { and, eq } from "drizzle-orm";

import type { App } from "../../app.ts";
import { follows } from "../../db/schema/index.ts";
import { notify } from "../../services/notifications.ts";
import { isBlocked } from "../../services/social/index.ts";
import * as deliver from "../deliver/index.ts";
import { queueBackfill } from "../remote/backfill.ts";
import { type Ctx, localUser, sender } from "./context.ts";

export async function onFollow(app: App, ctx: Ctx, follow: Follow) {
  const target = await localUser(app, ctx, follow.objectId);
  const follower = target && (await sender(app, ctx, follow));

  if (!target || !follower) {
    return;
  }

  const followId = follow.id?.href ?? null;

  if (await isBlocked(app, target.id, follower.id)) {
    await deliver.answerFollow(app, target.id, follower, followId, false);

    return;
  }

  const accepted = !target.requiresFollowApproval;
  const created = await app.db.transaction(async (tx) => {
    const [row] = await tx
      .insert(follows)
      .values({ followerId: follower.id, followeeId: target.id, accepted, apId: followId })
      .onConflictDoNothing()
      .returning();
    const type = accepted ? "follow" : "follow_request";

    if (row) {
      await notify(app, { userId: target.id, actorId: follower.id, type }, tx);
    }

    return row;
  });
  const [current] = created
    ? [created]
    : await app.db
        .update(follows)
        .set({ apId: followId })
        .where(and(eq(follows.followerId, follower.id), eq(follows.followeeId, target.id)))
        .returning();

  if (current?.accepted) {
    await deliver.answerFollow(app, target.id, follower, followId, true);
  }
}

export async function onAccept(app: App, ctx: Ctx, accept: Accept) {
  const row = await answeredFollow(app, ctx, accept);

  if (!row) {
    return;
  }

  const { follow, target } = row;

  if (!follow.accepted) {
    await app.db.transaction(async (tx) => {
      await tx.update(follows).set({ accepted: true }).where(eq(follows.id, follow.id));

      if (!target.requiresFollowApproval) {
        return;
      }

      const about = { userId: follow.followerId, actorId: target.id };

      await notify(app, { ...about, type: "follow_accepted" }, tx);
    });
  }

  await queueBackfill(app, target);
}

export async function onReject(app: App, ctx: Ctx, reject: Reject) {
  const row = await answeredFollow(app, ctx, reject);

  if (row) {
    await app.db.delete(follows).where(eq(follows.id, row.follow.id));
  }
}

export async function onBlock(app: App, ctx: Ctx, block: Block) {
  const target = await localUser(app, ctx, block.objectId);
  const actor = target && (await sender(app, ctx, block));

  if (!target || !actor) {
    return;
  }

  // They want no contact, so end follows both ways. Nobody is told.
  await app.db
    .delete(follows)
    .where(and(eq(follows.followerId, target.id), eq(follows.followeeId, actor.id)));
  await app.db
    .delete(follows)
    .where(and(eq(follows.followerId, actor.id), eq(follows.followeeId, target.id)));
}

/** The follow that an Accept or Reject answers, if the right person answers it. */
async function answeredFollow(app: App, ctx: Ctx, answer: Accept | Reject) {
  const target = await sender(app, ctx, answer);

  if (!target) {
    return null;
  }

  const id = answer.objectId?.href;
  const ours = id && /#follows\/([0-9a-f-]{36})$/.exec(id)?.[1];

  if (ours && id.startsWith(`${app.config.origin}/`)) {
    const [follow] = await app.db
      .select()
      .from(follows)
      .where(and(eq(follows.id, ours), eq(follows.followeeId, target.id)));

    if (follow) {
      return { follow, target };
    }
  }

  // Some servers send a Follow with an id of their own.
  const object = await answer.getObject({ suppressError: true }).catch(() => null);
  const follower = object instanceof Follow ? await localUser(app, ctx, object.actorId) : null;

  if (!follower) {
    return null;
  }

  const [follow] = await app.db
    .select()
    .from(follows)
    .where(and(eq(follows.followerId, follower.id), eq(follows.followeeId, target.id)));

  return follow ? { follow, target } : null;
}
