import type { TrackUpdate } from "@app/contract";
import { t } from "@app/i18n/node";
import { and, eq, isNull, ne } from "drizzle-orm";

import type { App } from "../../app.ts";
import { tombstones, tracks } from "../../db/schema/index.ts";
import * as deliver from "../../federation/deliver/index.ts";
import { AppError, invalidField, isUniqueViolation, notFound } from "../../lib/errors.ts";
import { textToHtml } from "../../lib/text.ts";
import type { TrackRow } from "../../present/index.ts";
import type { Viewer } from "../auth/sessions.ts";
import { replaceImage } from "../files.ts";
import { getTrack, ownTrack } from "./find.ts";
import { freeSlug, RESERVED_SLUGS } from "./slugs.ts";

export async function updateTrack(app: App, id: string, userId: string, update: TrackUpdate) {
  const before = await ownTrack(app, id, userId);
  if (update.slug && RESERVED_SLUGS.has(update.slug))
    throw invalidField("slug", t("errors.addressReserved"));
  const publishing = update.visibility && update.visibility !== "private" && !before.publishedAt;
  // Until it is published nobody has the link, so the address follows the title.
  const slug =
    update.slug ??
    (update.title && update.title !== before.title && !before.publishedAt
      ? await freeSlug(app.db, userId, update.title)
      : before.slug);
  try {
    await app.db
      .update(tracks)
      .set({
        ...update,
        slug,
        ...(update.genre !== undefined ? { genre: update.genre || null } : {}),
        ...(update.description !== undefined
          ? { descriptionHtml: textToHtml(update.description) }
          : {}),
        ...(publishing && before.state === "ready" ? { publishedAt: new Date() } : {}),
        updatedAt: new Date(),
      })
      .where(eq(tracks.id, id));
  } catch (error) {
    if (isUniqueViolation(error, "tracks_user_slug")) {
      const message = t("errors.addressUsed");
      throw new AppError("conflict", message, { fields: { slug: message } });
    }
    throw error;
  }
  await deliver.syncTrack(app, id);
  return getTrack(app, id, userId);
}

export async function setTrackArtwork(app: App, id: string, userId: string, file: string | null) {
  const track = await ownTrack(app, id, userId);
  const artwork = await replaceImage(app, "artwork", track.artwork, file);
  await app.db.update(tracks).set({ artwork, updatedAt: new Date() }).where(eq(tracks.id, id));
  await deliver.syncTrack(app, id);
  return getTrack(app, id, userId);
}

export async function deleteTrack(app: App, id: string, viewer: Viewer) {
  const [track] = await app.db.select().from(tracks).where(eq(tracks.id, id));
  if (!track || (track.visibility === "private" && track.userId !== viewer.id))
    throw notFound("track");
  if (track.userId !== viewer.id && !viewer.isModerator) {
    throw new AppError("forbidden", t("errors.deleteTrackForbidden"));
  }
  await removeTrack(app, track);
}

/** Deletes a track, local or remote, with its files. */
export async function removeTrack(app: App, track: TrackRow) {
  if (!track.apId) await deliver.deleteTrack(app, track);
  await app.db.transaction(async (tx) => {
    const keys = [track.artwork, track.streamKey, track.originalKey].filter(
      (key): key is string => key !== null && !/^https?:/.test(key),
    );
    if (keys.length > 0) await app.jobs.add("delete-files", { keys }, { tx });
    if (!track.apId)
      await tx.insert(tombstones).values({ id: track.id, type: "track" }).onConflictDoNothing();
    await tx.delete(tracks).where(eq(tracks.id, track.id));
  });
}

/** Called when processing ends: a public track goes out to followers now. */
export async function publishIfReady(app: App, id: string) {
  await app.db
    .update(tracks)
    .set({ publishedAt: new Date() })
    .where(
      and(
        eq(tracks.id, id),
        eq(tracks.state, "ready"),
        ne(tracks.visibility, "private"),
        isNull(tracks.publishedAt),
      ),
    );
  await deliver.syncTrack(app, id);
}
