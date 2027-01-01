import { Accept, Follow, Reject, Undo } from "@fedify/vocab";
import { inArray } from "drizzle-orm";

import type { App } from "../../app.ts";
import { follows } from "../../db/schema/index.ts";
import type { UserRow } from "../../present/index.ts";
import { actorUri, createContext, type Ctx } from "../objects.ts";
import { fragment, pairKey, sendTo } from "./send.ts";

type FollowRow = typeof follows.$inferSelect;
const followActivity = (ctx: Ctx, row: FollowRow, target: UserRow) => {
  const actor = ctx.getActorUri(row.followerId);

  return new Follow({
    id: fragment(actor, `follows/${row.id}`),
    actor,
    object: actorUri(ctx, target),
    to: actorUri(ctx, target),
  });
};

export async function follow(app: App, row: FollowRow, target: UserRow) {
  const ctx = createContext(app);

  await sendTo(
    ctx,
    row.followerId,
    target,
    followActivity(ctx, row, target),
    pairKey(row.followerId, target.id),
  );
}

export async function unfollow(app: App, row: FollowRow, target: UserRow) {
  const ctx = createContext(app);
  const object = followActivity(ctx, row, target);

  await sendTo(
    ctx,
    row.followerId,
    target,
    new Undo({
      id: new URL(`${object.id?.href}/undo`),
      actor: ctx.getActorUri(row.followerId),
      object,
      to: actorUri(ctx, target),
    }),
    pairKey(row.followerId, target.id),
  );
}

export async function answerFollow(
  app: App,
  userId: string,
  follower: UserRow,
  followApId: string | null,
  accept: boolean,
) {
  const ctx = createContext(app);
  const actor = ctx.getActorUri(userId);
  const Type = accept ? Accept : Reject;

  await sendTo(
    ctx,
    userId,
    follower,
    new Type({
      id: fragment(actor, `${accept ? "accepts" : "rejects"}/${follower.id}-${Date.now()}`),
      actor,
      to: actorUri(ctx, follower),
      object: new Follow({
        id: followApId ? new URL(followApId) : null,
        actor: actorUri(ctx, follower),
        object: actor,
      }),
    }),
    pairKey(userId, follower.id),
  );
}

/** After a server block: ends the follows that its people have here. */
export async function rejectFollowers(app: App, remoteIds: string[]) {
  if (remoteIds.length === 0) {
    return;
  }

  await app.db.delete(follows).where(inArray(follows.followerId, remoteIds));
}
