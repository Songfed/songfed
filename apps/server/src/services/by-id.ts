import { eq, inArray } from "drizzle-orm";

import type { App } from "../app.ts";
import { comments, tracks, users } from "../db/schema/index.ts";
import {
  type CommentRow,
  type TrackWithUser,
  trackWithUser,
  type UserRow,
} from "../present/index.ts";

/** Tracks with their owners, in no order. Checks nothing about who may see them. */
export async function tracksById(app: App, ids: string[]): Promise<TrackWithUser[]> {
  if (ids.length === 0) {
    return [];
  }

  return app.db
    .select(trackWithUser)
    .from(tracks)
    .innerJoin(users, eq(users.id, tracks.userId))
    .where(inArray(tracks.id, ids));
}

/** Comments with their authors, in no order. Checks nothing about who may see them. */
export async function commentsById(
  app: App,
  ids: string[],
): Promise<{ comment: CommentRow; user: UserRow }[]> {
  if (ids.length === 0) {
    return [];
  }

  return app.db
    .select({ comment: comments, user: users })
    .from(comments)
    .innerJoin(users, eq(users.id, comments.userId))
    .where(inArray(comments.id, ids));
}
