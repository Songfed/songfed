import { t } from "@app/i18n/node";
import { and, eq } from "drizzle-orm";

import type { App } from "../../app.ts";
import { tracks, users } from "../../db/schema/index.ts";
import { AppError, notFound } from "../../lib/errors.ts";
import {
  toTracks,
  type TrackRow,
  trackWithUser,
  viewableTrack,
  type ViewerId,
} from "../../present/index.ts";
import { findUser } from "../users/find.ts";

export const ownerJoin = eq(users.id, tracks.userId);

/** Finds a track that the viewer may open. */
export async function findTrack(app: App, id: string, viewer: ViewerId) {
  const [row] = await app.db
    .select(trackWithUser)
    .from(tracks)
    .innerJoin(users, ownerJoin)
    .where(and(eq(tracks.id, id), viewableTrack(viewer)));

  if (!row) {
    throw notFound("track");
  }

  return row;
}

export async function getTrack(app: App, id: string, viewer: ViewerId) {
  const [track] = await toTracks(app, [await findTrack(app, id, viewer)], viewer);

  if (!track) {
    throw notFound("track");
  }

  return track;
}

export async function getTrackBySlug(app: App, ref: string, slug: string, viewer: ViewerId) {
  const owner = await findUser(app, ref);
  const [row] = await app.db
    .select(trackWithUser)
    .from(tracks)
    .innerJoin(users, ownerJoin)
    .where(
      and(eq(tracks.userId, owner.id), eq(tracks.slug, slug.toLowerCase()), viewableTrack(viewer)),
    );
  const [track] = row ? await toTracks(app, [row], viewer) : [];

  if (!track) {
    throw notFound("track");
  }

  return track;
}

export async function ownTrack(app: App, id: string, userId: string): Promise<TrackRow> {
  const { track } = await findTrack(app, id, userId);

  if (track.userId !== userId) {
    throw new AppError("forbidden", t("errors.editTrackForbidden"));
  }

  return track;
}
