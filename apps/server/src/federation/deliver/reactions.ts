import { Announce, Like, PUBLIC_COLLECTION, Undo } from "@fedify/vocab";
import { Temporal } from "temporal-polyfill";

import type { App } from "../../app.ts";
import type { likes } from "../../db/schema/index.ts";
import type { TrackRow, UserRow } from "../../present/index.ts";
import { actorUri, createContext, type Ctx, trackUri } from "../objects.ts";
import { remoteFollowers } from "./audience.ts";
import { fragment, type Remote, send } from "./send.ts";

type Reaction = Pick<typeof likes.$inferSelect, "id" | "userId" | "createdAt">;

function reactionActivity(
  ctx: Ctx,
  kind: "like" | "repost",
  row: Reaction,
  track: TrackRow,
  owner: UserRow,
) {
  const actor = ctx.getActorUri(row.userId);
  const id = fragment(actor, `${kind}s/${row.id}`);
  const object = trackUri(ctx, track);

  return kind === "like"
    ? new Like({ id, actor, object, to: actorUri(ctx, owner) })
    : new Announce({
        id,
        actor,
        object,
        to: PUBLIC_COLLECTION,
        ccs: [ctx.getFollowersUri(row.userId), actorUri(ctx, owner)],
        published: Temporal.Instant.fromEpochMilliseconds(row.createdAt.getTime()),
      });
}

/** A like concerns only the owner; a repost also goes to followers. */
const reactionAudience = async (
  app: App,
  kind: "like" | "repost",
  userId: string,
  owner: UserRow,
): Promise<Remote[]> => [owner, ...(kind === "repost" ? await remoteFollowers(app, userId) : [])];

/** Whether a repost would tell followers about an unlisted track that they don't know. */
const spreadsLink = (kind: "like" | "repost", track: TrackRow, owner: UserRow) =>
  kind === "repost" && !owner.domain && track.visibility !== "public";

export async function react(
  app: App,
  kind: "like" | "repost",
  row: Reaction,
  track: TrackRow,
  owner: UserRow,
) {
  if (spreadsLink(kind, track, owner)) {
    return;
  }

  const ctx = createContext(app);

  await send(
    ctx,
    row.userId,
    await reactionAudience(app, kind, row.userId, owner),
    reactionActivity(ctx, kind, row, track, owner),
    `${row.userId}:${track.id}`,
  );
}

export async function unreact(
  app: App,
  kind: "like" | "repost",
  row: Reaction,
  track: TrackRow,
  owner: UserRow,
) {
  if (spreadsLink(kind, track, owner) && !track.announcedAt) {
    return;
  }

  const ctx = createContext(app);
  const object = reactionActivity(ctx, kind, row, track, owner);

  await send(
    ctx,
    row.userId,
    await reactionAudience(app, kind, row.userId, owner),
    new Undo({
      id: new URL(`${object.id?.href}/undo`),
      actor: ctx.getActorUri(row.userId),
      object,
      tos: object.toIds,
      ccs: object.ccIds,
    }),
    `${row.userId}:${track.id}`,
  );
}
