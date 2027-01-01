import { stat } from "node:fs/promises";
import { extname } from "node:path";

import { t } from "@app/i18n/node";
import { eq, sql } from "drizzle-orm";

import type { App } from "../../app.ts";
import { inserted } from "../../db/index.ts";
import { accounts, tracks } from "../../db/schema/index.ts";
import { randomToken } from "../../lib/crypto.ts";
import { AppError, isUniqueViolation } from "../../lib/errors.ts";
import { MediaError, probe } from "../../media/ffmpeg.ts";
import { getTrack } from "./find.ts";
import { freeSlug } from "./slugs.ts";

export const AUDIO_TYPES = [
  ".mp3",
  ".wav",
  ".flac",
  ".ogg",
  ".oga",
  ".opus",
  ".m4a",
  ".aac",
  ".aif",
  ".aiff",
  ".webm",
  ".mka",
  ".caf",
];

export async function assertQuota(app: App, userId: string, extra: number) {
  const [row] = await app.db
    .select({ used: sql<string>`coalesce(sum(${tracks.bytes}), 0)` })
    .from(tracks)
    .where(eq(tracks.userId, userId));

  if (Number(row?.used ?? 0) + extra > app.config.USER_QUOTA_BYTES) {
    throw new AppError("payload_too_large", t("errors.storageFull"));
  }
}

/** Takes an uploaded file from a temporary path. */
export async function createTrack(app: App, userId: string, path: string, filename: string) {
  const { size } = await stat(path);

  await assertQuota(app, userId, size);
  const info = await probe(app.config, path).catch((error) => {
    if (error instanceof MediaError) {
      throw new AppError("unsupported_media_type", t("errors.noAudio"));
    }

    throw error;
  });

  if (info.durationMs > app.config.MAX_TRACK_SECONDS * 1000) {
    throw new AppError(
      "payload_too_large",
      t("errors.trackTooLong", { count: Math.round(app.config.MAX_TRACK_SECONDS / 60) }),
    );
  }

  const extension = extname(filename).toLowerCase();
  const safeExtension = AUDIO_TYPES.includes(extension) ? extension : ".audio";
  const title = (
    info.title ||
    filename
      .slice(0, filename.length - extension.length)
      .replace(/[_]+/g, " ")
      .trim() ||
    "Untitled"
  ).slice(0, 200);
  const [account] = await app.db.select().from(accounts).where(eq(accounts.userId, userId));
  const originalKey = `tracks/${randomToken(16)}/original${safeExtension}`;

  await app.storage.putFile(originalKey, path, "application/octet-stream");
  const insert = () =>
    app.db.transaction(async (tx) => {
      const track = inserted(
        await tx
          .insert(tracks)
          .values({
            userId,
            title,
            originalKey,
            slug: await freeSlug(tx, userId, title),
            genre: info.genre?.slice(0, 50) ?? null,
            license: account?.defaultLicense,
            visibility: "private",
            state: "processing",
            originalName: filename,
            bytes: size,
            durationMs: info.durationMs || null,
          })
          .returning({ id: tracks.id }),
      );

      await app.jobs.add("process-track", { trackId: track.id }, { tx });

      return track.id;
    });
  // Two uploads with one title can pick the same slug; the second try sees the first.
  const id = await insert()
    .catch((error) => {
      if (isUniqueViolation(error, "tracks_user_slug")) {
        return insert();
      }

      throw error;
    })
    .catch(async (error) => {
      await app.storage.delete(originalKey); // no track will ever name it
      throw error;
    });

  return getTrack(app, id, userId);
}
