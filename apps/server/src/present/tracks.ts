import type * as api from "@app/contract";
import { t } from "@app/i18n/node";
import { and, eq, inArray } from "drizzle-orm";

import type { App } from "../app.ts";
import { likes, reposts } from "../db/schema/index.ts";
import { imageUrl, trackPath } from "./paths.ts";
import type { TrackWithUser, ViewerId } from "./rows.ts";
import { toUser } from "./users.ts";

export async function toTracks(
  app: App,
  rows: TrackWithUser[],
  viewer: ViewerId,
): Promise<api.Track[]> {
  const ids = [...new Set(rows.map(({ track }) => track.id))];
  const mine = async (table: typeof likes | typeof reposts) =>
    viewer && ids.length > 0
      ? new Set(
          (
            await app.db
              .select({ id: table.trackId })
              .from(table)
              .where(and(eq(table.userId, viewer), inArray(table.trackId, ids)))
          ).map((row) => row.id),
        )
      : new Set<string>();
  const [liked, reposted] = await Promise.all([mine(likes), mine(reposts)]);
  const { origin, domain } = app.config;

  return rows.map(({ track, user }) => {
    const isLocal = user.domain === null;
    const isOwner = viewer === track.userId;
    const audioUrl = isLocal
      ? `${origin}/media/tracks/${track.id}/audio.mp3`
      : track.remoteAudioUrl;

    return {
      id: track.id,
      slug: track.slug,
      path: trackPath(user, track.slug),
      title: track.title,
      description: track.description,
      descriptionHtml: track.descriptionHtml,
      user: toUser(app.config, user),
      artworkUrl: imageUrl(app.config, track.artwork),
      durationMs: track.durationMs,
      waveform: track.waveform,
      streamUrl: track.state === "ready" ? audioUrl : null,
      downloadUrl:
        isLocal && track.originalKey && (track.downloadable || isOwner)
          ? `${origin}/media/tracks/${track.id}/original`
          : null,
      genre: track.genre,
      tags: track.tags,
      license: track.license,
      visibility: track.visibility,
      state: track.state,
      processingError: isOwner ? problemText(track.processingError) : null,
      downloadable: track.downloadable,
      isLocal,
      originDomain: user.domain ?? domain,
      originalUrl: isLocal ? null : (track.url ?? track.apId),
      counts: {
        plays: track.playCount,
        likes: track.likeCount,
        reposts: track.repostCount,
        comments: track.commentCount,
      },
      viewer: viewer
        ? { liked: liked.has(track.id), reposted: reposted.has(track.id), isOwner }
        : null,
      publishedAt: track.publishedAt?.toISOString() ?? null,
      createdAt: track.createdAt.toISOString(),
    };
  });
}

/** Tracks that failed before texts could be translated hold a whole sentence instead of a code. */
const problemText = (problem: string | null) =>
  problem === "damaged" || problem === "failed" ? t(`errors.processing.${problem}`) : problem;
