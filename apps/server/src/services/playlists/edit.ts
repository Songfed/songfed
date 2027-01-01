import type { PlaylistCreate, PlaylistUpdate } from "@app/contract";
import { t } from "@app/i18n/node";
import { and, eq, inArray, sql } from "drizzle-orm";

import type { App } from "../../app.ts";
import type { Tx } from "../../db/index.ts";
import { playlists, playlistTracks, tracks, users } from "../../db/schema/index.ts";
import { AppError, isUniqueViolation, notFound } from "../../lib/errors.ts";
import { type PlaylistRow, viewableTrack } from "../../present/index.ts";
import type { Viewer } from "../auth/sessions.ts";
import { replaceImage } from "../files.ts";
import { freeSlug } from "../tracks/slugs.ts";
import { getPlaylist } from "./find.ts";

const MAX_TRACKS = 500;

/** Rejects tracks that don't exist or that this user can't open. */
async function assertUsable(db: Tx, userId: string, ids: string[]) {
  const unique = [...new Set(ids)];

  if (unique.length === 0) {
    return unique;
  }

  const found = await db
    .select({ id: tracks.id })
    .from(tracks)
    .innerJoin(users, eq(users.id, tracks.userId))
    .where(and(inArray(tracks.id, unique), viewableTrack(userId)));

  if (found.length !== unique.length) {
    throw notFound("track");
  }

  return unique;
}

const insertTracks = async (tx: Tx, playlistId: string, ids: string[]) => {
  if (ids.length > 0) {
    await tx
      .insert(playlistTracks)
      .values(ids.map((trackId, position) => ({ playlistId, trackId, position })));
  }
};

export async function createPlaylist(
  app: App,
  userId: string,
  { trackIds, ...input }: PlaylistCreate,
) {
  const ids = await assertUsable(app.db, userId, trackIds);
  const insert = () =>
    app.db.transaction(async (tx) => {
      const [playlist] = await tx
        .insert(playlists)
        .values({ ...input, userId, slug: await freeSlug(tx, userId, input.title, "playlists") })
        .returning();

      if (!playlist) {
        throw new Error("insert returned nothing");
      }

      await insertTracks(tx, playlist.id, ids);

      return playlist.id;
    });
  const id = await insert().catch((error) => {
    if (isUniqueViolation(error, "playlists_user_slug")) {
      return insert();
    }

    throw error;
  });

  return getPlaylist(app, id, userId);
}

/** Locks the playlist until the transaction ends, so that two edits at once can't mix up the order. */
async function lockOwn(tx: Tx, id: string, userId: string): Promise<PlaylistRow> {
  const [playlist] = await tx.select().from(playlists).where(eq(playlists.id, id)).for("update");

  if (!playlist || (playlist.visibility === "private" && playlist.userId !== userId)) {
    throw notFound("playlist");
  }

  if (playlist.userId !== userId) {
    throw new AppError("forbidden", t("errors.editPlaylistForbidden"));
  }

  return playlist;
}

/**
 * `edit` may use only the connection that it gets. Asking the pool for a second one
 * while holding the first can leave every request waiting for another, for good.
 */
async function editOwn(app: App, id: string, userId: string, edit: (tx: Tx) => Promise<unknown>) {
  await app.db.transaction(async (tx) => {
    await lockOwn(tx, id, userId);
    await edit(tx);
    await tx.update(playlists).set({ updatedAt: new Date() }).where(eq(playlists.id, id));
  });

  return getPlaylist(app, id, userId);
}

export const updatePlaylist = (app: App, id: string, userId: string, update: PlaylistUpdate) =>
  editOwn(app, id, userId, async (tx) => {
    if (Object.keys(update).length > 0) {
      await tx.update(playlists).set(update).where(eq(playlists.id, id));
    }
  });

export async function setPlaylistTracks(app: App, id: string, userId: string, trackIds: string[]) {
  return editOwn(app, id, userId, async (tx) => {
    // Tracks already in the playlist may have become private since; keep them.
    const current = await tx.select().from(playlistTracks).where(eq(playlistTracks.playlistId, id));
    const known = new Set(current.map((row) => row.trackId));

    await assertUsable(
      tx,
      userId,
      trackIds.filter((trackId) => !known.has(trackId)),
    );
    await tx.delete(playlistTracks).where(eq(playlistTracks.playlistId, id));
    await insertTracks(tx, id, [...new Set(trackIds)]);
  });
}

export async function addPlaylistTrack(app: App, id: string, userId: string, trackId: string) {
  await assertUsable(app.db, userId, [trackId]);

  return editOwn(app, id, userId, async (tx) => {
    const [last] = await tx
      .select({
        count: sql<number>`count(*)::int`,
        max: sql<number>`coalesce(max(${playlistTracks.position}), -1)::int`,
      })
      .from(playlistTracks)
      .where(eq(playlistTracks.playlistId, id));

    if ((last?.count ?? 0) >= MAX_TRACKS) {
      throw new AppError("validation_failed", t("errors.playlistFull", { count: MAX_TRACKS }));
    }

    await tx
      .insert(playlistTracks)
      .values({ playlistId: id, trackId, position: (last?.max ?? -1) + 1 })
      .onConflictDoNothing();
  });
}

export const removePlaylistTrack = (app: App, id: string, userId: string, trackId: string) =>
  editOwn(app, id, userId, (tx) =>
    tx
      .delete(playlistTracks)
      .where(and(eq(playlistTracks.playlistId, id), eq(playlistTracks.trackId, trackId))),
  );

export async function setPlaylistArtwork(app: App, id: string, userId: string, file: string) {
  await lockOwn(app.db, id, userId); // refuses before the work of drawing it
  await replaceImage(app, "artwork", file, async (tx, artwork) => {
    const before = await lockOwn(tx, id, userId);

    await tx.update(playlists).set({ artwork, updatedAt: new Date() }).where(eq(playlists.id, id));

    return before.artwork;
  });

  return getPlaylist(app, id, userId);
}

export async function deletePlaylist(app: App, id: string, viewer: Viewer) {
  const [playlist] = await app.db.select().from(playlists).where(eq(playlists.id, id));

  if (!playlist || (playlist.visibility === "private" && playlist.userId !== viewer.id)) {
    throw notFound("playlist");
  }

  if (playlist.userId !== viewer.id && !viewer.isModerator) {
    throw new AppError("forbidden", t("errors.deletePlaylistForbidden"));
  }

  const { artwork } = playlist;

  await app.db.transaction(async (tx) => {
    await tx.delete(playlists).where(eq(playlists.id, id));

    if (artwork) {
      await app.jobs.add("delete-files", { keys: [artwork] }, { tx });
    }
  });
}
