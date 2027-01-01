import { and, eq, type SQL, sql } from "drizzle-orm";

import { blocks, type comments, mutes, tracks, users } from "../db/schema/index.ts";
import type { ViewerId } from "./rows.ts";

export const activeUser = sql`(${users.suspendedAt} is null and ${users.deletedAt} is null and ${users.kind} <> 'instance')`;

/** `alice` or `bob@other.example`, written exactly as in the search index. */
export const handleText = sql`(${users.username} || coalesce('@' || ${users.domain}, ''))`;

/** No block between the viewer and the user, in either direction. */
export function notBlocked(
  viewer: ViewerId,
  userId: SQL | typeof users.id | typeof comments.userId = users.id,
) {
  if (!viewer) {
    return sql`true`;
  }

  return sql`not exists (select 1 from ${blocks} b where (b.blocker_id = ${viewer} and b.blocked_id = ${userId}) or (b.blocker_id = ${userId} and b.blocked_id = ${viewer}))`;
}

/**
 * The viewer didn't mute the user. For what comes to people by itself, such as the feed,
 * charts, comments and notifications. A muted person's own pages stay as they are.
 */
export function notMuted(viewer: ViewerId, userId: SQL | typeof users.id = users.id) {
  if (!viewer) {
    return sql`true`;
  }

  return sql`not exists (select 1 from ${mutes} m where m.muter_id = ${viewer} and m.muted_id = ${userId})`;
}

/** Tracks that may appear in lists for this viewer. Needs users joined as the owner. */
export const listedTrack = (viewer: ViewerId) =>
  and(
    eq(tracks.visibility, "public"),
    eq(tracks.state, "ready"),
    activeUser,
    notBlocked(viewer),
  ) as SQL;

/** Tracks that the viewer may open. Needs users joined as the owner. */
export function viewableTrack(viewer: ViewerId) {
  const open = sql`(${tracks.visibility} <> 'private' and ${tracks.state} = 'ready' and ${activeUser})`;

  return viewer ? sql`(${open} or ${tracks.userId} = ${viewer})` : open;
}
