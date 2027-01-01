import { type Announce, Audio, type Like, Note, Video } from "@fedify/vocab";

import type { App } from "../../app.ts";
import { likes, reposts } from "../../db/schema/index.ts";
import { notify } from "../../services/notifications.ts";
import { hasLocalFollower, isBlocked } from "../../services/social/index.ts";
import { signedLoader } from "../remote/loaders.ts";
import { persistTrack } from "../remote/tracks.ts";
import { isFromVideo, ownerOf } from "../remote/videos.ts";
import { type Ctx, knownTrack, sender } from "./context.ts";

export const onLike = (app: App, ctx: Ctx, like: Like) => react(app, ctx, like, "like");
export const onAnnounce = (app: App, ctx: Ctx, announce: Announce) =>
  react(app, ctx, announce, "repost");

async function react(app: App, ctx: Ctx, activity: Like | Announce, kind: "like" | "repost") {
  const actor = await sender(app, ctx, activity);

  if (!actor) {
    return;
  }

  const track =
    (await knownTrack(app, ctx, activity.objectId)) ??
    (kind === "repost" ? await fetchReposted(app, ctx, activity, actor.id) : null);

  if (!track || (await isBlocked(app, actor.id, track.userId))) {
    return;
  }

  // This is how a PeerTube channel publishes. It isn't a repost.
  if (kind === "repost" && track.userId === actor.id && isFromVideo(track)) {
    return;
  }

  const table = kind === "like" ? likes : reposts;
  const about = { userId: track.userId, actorId: actor.id, type: kind, trackId: track.id };

  await app.db.transaction(async (tx) => {
    const [created] = await tx
      .insert(table)
      .values({ userId: actor.id, trackId: track.id, apId: activity.id?.href ?? null })
      .onConflictDoNothing()
      .returning();

    if (created) {
      await notify(app, about, tx);
    }
  });
}

/** Someone followed here reposts a track we haven't seen: fetch it. */
async function fetchReposted(app: App, ctx: Ctx, activity: Like | Announce, actorId: string) {
  if (!activity.objectId || ctx.parseUri(activity.objectId)) {
    return null;
  }

  if (!(await hasLocalFollower(app, actorId))) {
    return null;
  }

  const loaders = { documentLoader: await signedLoader(ctx) };
  const object = await activity.getObject(loaders).catch(() => null);

  if (!(object instanceof Audio || object instanceof Note || object instanceof Video)) {
    return null;
  }

  const owner = await ownerOf(app, object, loaders);

  return owner && (await persistTrack(app, object, owner, loaders));
}
