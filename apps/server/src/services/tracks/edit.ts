import type { TrackUpdate } from "@app/contract";
import { t } from "@app/i18n/node";
import { and, eq, isNull, ne, sql } from "drizzle-orm";

import type { App } from "../../app.ts";
import { tombstones, tracks } from "../../db/schema/index.ts";
import * as deliver from "../../federation/deliver/index.ts";
import {
  AppError,
  invalidField,
  isUniqueViolation,
  notFound,
  takenField,
} from "../../lib/errors.ts";
import { textToHtml } from "../../lib/text.ts";
import { isStored, type TrackRow } from "../../present/index.ts";
import type { Viewer } from "../auth/sessions.ts";
import { buryComments } from "../comments.ts";
import { replaceImage } from "../files.ts";
import { getTrack, ownTrack } from "./find.ts";
import { freeSlug, RESERVED_SLUGS } from "./slugs.ts";

export async function updateTrack(app: App, id: string, userId: string, update: TrackUpdate) {
  const before = await ownTrack(app, id, userId);

  if (update.slug && RESERVED_SLUGS.has(update.slug)) {
    throw invalidField("slug", t("errors.addressReserved"));
  }

  const changes: Partial<typeof tracks.$inferInsert> = { ...update, updatedAt: new Date() };
  const isPublished = before.publishedAt !== null;
  const newTitle = update.title === before.title ? undefined : update.title;
  const becomesVisible = update.visibility !== undefined && update.visibility !== "private";

  // Until it is published nobody has the link, so the address follows the title.
  if (!update.slug && newTitle && !isPublished) {
    changes.slug = await freeSlug(app.db, userId, newTitle);
  }

  if (update.genre !== undefined) {
    changes.genre = update.genre || null;
  }

  if (update.description !== undefined) {
    changes.descriptionHtml = textToHtml(update.description);
  }

  if (becomesVisible && !isPublished && before.state === "ready") {
    changes.publishedAt = new Date();
  }

  try {
    await app.db.update(tracks).set(changes).where(eq(tracks.id, id));
  } catch (error) {
    if (isUniqueViolation(error, "tracks_user_slug")) {
      throw takenField("slug", t("errors.addressUsed"));
    }

    throw error;
  }

  // Processing may have ended since the track was read above, and then nobody else publishes it.
  await publishIfReady(app, id);

  return getTrack(app, id, userId);
}

export async function setTrackArtwork(app: App, id: string, userId: string, file: string | null) {
  await ownTrack(app, id, userId);
  await replaceImage(app, "artwork", file, async (tx, artwork) => {
    const [before] = await tx.select().from(tracks).where(eq(tracks.id, id)).for("update");

    // Deleted meanwhile.
    if (!before) {
      throw notFound("track");
    }

    await tx.update(tracks).set({ artwork, updatedAt: new Date() }).where(eq(tracks.id, id));

    return before.artwork;
  });
  await deliver.syncTrack(app, id);

  return getTrack(app, id, userId);
}

export async function deleteTrack(app: App, id: string, viewer: Viewer) {
  const [track] = await app.db.select().from(tracks).where(eq(tracks.id, id));

  if (!track || (track.visibility === "private" && track.userId !== viewer.id)) {
    throw notFound("track");
  }

  if (track.userId !== viewer.id && !viewer.isModerator) {
    throw new AppError("forbidden", t("errors.deleteTrackForbidden"));
  }

  await removeTrack(app, track);
}

/** Deletes a track, local or remote, with its files. */
export async function removeTrack(app: App, track: TrackRow) {
  if (!track.apId) {
    await deliver.deleteTrack(app, track);
  }

  await app.db.transaction(async (tx) => {
    const keys = [track.artwork, track.streamKey, track.originalKey].filter(isStored);

    if (keys.length > 0) {
      await app.jobs.add("delete-files", { keys }, { tx });
    }

    if (!track.apId) {
      await tx.insert(tombstones).values({ id: track.id, type: "track" }).onConflictDoNothing();
    }

    await buryComments(tx, sql`c.track_id = ${track.id}`);
    await deliver.planWithdrawal(app, tx, track);
    await tx.delete(tracks).where(eq(tracks.id, track.id));
  });
}

/** A track that is ready and not private goes out to followers now, if it hasn't yet. */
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
