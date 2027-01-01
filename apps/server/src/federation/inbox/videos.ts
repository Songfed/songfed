import type { Video } from "@fedify/vocab";
import { eq } from "drizzle-orm";

import type { App } from "../../app.ts";
import { reposts, tracks } from "../../db/schema/index.ts";
import { trackColumns, type UserRow } from "../../present/index.ts";
import { hasLocalFollower } from "../../services/social/index.ts";
import { removeTrack } from "../../services/tracks/edit.ts";
import type { Loaders } from "../remote/loaders.ts";
import { persistTrack } from "../remote/tracks.ts";
import { isFromVideo, ownerOf } from "../remote/videos.ts";

/**
 * A new or changed video from PeerTube. The account sends it, but the track belongs to
 * its channel. For those who follow only the account, it counts as a repost by the account.
 */
export async function receiveVideo(app: App, video: Video, author: UserRow, loaders: Loaders) {
  if (!video.id || !video.attributionIds.some((id) => id.href === author.apId)) {
    return;
  }

  const [known] = await app.db
    .select(trackColumns)
    .from(tracks)
    .where(eq(tracks.apId, video.id.href));
  const follows = await hasLocalFollower(app, author.id);
  const owner = await ownerOf(app, video, loaders);

  if (!owner || (known && known.userId !== owner.id)) {
    return;
  }

  if (!known && !follows && !(await hasLocalFollower(app, owner.id))) {
    return;
  }

  const track = await persistTrack(app, video, owner, loaders);

  if (!track) {
    if (known) {
      await removeTrack(app, known);
    }
  } else if (!known && follows && owner.id !== author.id) {
    await app.db
      .insert(reposts)
      .values({ userId: author.id, trackId: track.id })
      .onConflictDoNothing();
  }
}

/** The account deletes a video of its channel, so the same server is enough. */
export async function removeVideo(app: App, id: string, actorId: URL): Promise<boolean> {
  const [track] = await app.db.select(trackColumns).from(tracks).where(eq(tracks.apId, id));

  if (!track || !isFromVideo(track) || new URL(id).origin !== actorId.origin) {
    return false;
  }

  await removeTrack(app, track);

  return true;
}
