import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";

import type { App } from "../app.ts";
import type { Tx } from "../db/index.ts";
import { comments, notifications, tracks, users } from "../db/schema/index.ts";
import { afterKeyset, encodeKeyset, paginate } from "../lib/cursor.ts";
import {
  activeUser,
  notBlocked,
  notMuted,
  toComment,
  toTracks,
  toUser,
  trackWithUser,
  viewableTrack,
} from "../present/index.ts";

type NewNotification = Omit<typeof notifications.$inferInsert, "id" | "createdAt" | "readAt">;

/** Tells a local user about something. Ignores remote users and their own actions. */
export async function notify(app: App, input: NewNotification, tx: Tx = app.db) {
  if (input.userId === input.actorId) {
    return;
  }

  const [recipient] = await tx
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, input.userId), isNull(users.domain), notBlocked(input.actorId)));

  if (!recipient) {
    return;
  }

  if (input.type !== "comment" && input.type !== "reply") {
    // Liking, unliking and liking again should not pile up.
    await tx.delete(notifications).where(sameAs(input));
  }

  await tx.insert(notifications).values(input);
}

export async function withdraw(app: App, input: NewNotification) {
  await app.db.delete(notifications).where(sameAs(input));
}

const sameAs = (input: NewNotification) =>
  and(
    eq(notifications.userId, input.userId),
    eq(notifications.actorId, input.actorId),
    eq(notifications.type, input.type),
    input.trackId ? eq(notifications.trackId, input.trackId) : undefined,
  );

/** What this person sees. A track can become private after they were told about it. */
export const visibleTo = (userId: string) =>
  and(
    eq(notifications.userId, userId),
    activeUser,
    notBlocked(userId),
    notMuted(userId),
    or(
      isNull(notifications.trackId),
      sql`exists (select 1 from ${tracks} join ${users} on ${users.id} = ${tracks.userId}
        where ${tracks.id} = ${notifications.trackId} and ${viewableTrack(userId)})`,
    ),
  );

export async function listNotifications(
  app: App,
  userId: string,
  { cursor, limit }: { cursor?: string; limit: number },
) {
  const rows = await app.db
    .select({
      notification: notifications,
      actor: users,
      at: notifications.createdAt,
      id: notifications.id,
    })
    .from(notifications)
    .innerJoin(users, eq(users.id, notifications.actorId))
    .where(and(visibleTo(userId), afterKeyset(cursor, notifications.createdAt, notifications.id)))
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(limit + 1);
  const { items, nextCursor } = paginate(rows, limit, encodeKeyset);
  const trackIds = items.flatMap((row) => row.notification.trackId ?? []);
  const commentIds = items.flatMap((row) => row.notification.commentId ?? []);
  const trackRows = trackIds.length
    ? await app.db
        .select(trackWithUser)
        .from(tracks)
        .innerJoin(users, eq(users.id, tracks.userId))
        .where(inArray(tracks.id, trackIds))
    : [];
  const commentRows = commentIds.length
    ? await app.db
        .select({ comment: comments, user: users })
        .from(comments)
        .innerJoin(users, eq(users.id, comments.userId))
        .where(inArray(comments.id, commentIds))
    : [];
  const presented = await toTracks(app, trackRows, userId);

  return {
    items: items.map(({ notification: n, actor }) => {
      const track = presented.find((t) => t.id === n.trackId) ?? null;
      const comment = commentRows.find((c) => c.comment.id === n.commentId);

      return {
        id: n.id,
        type: n.type,
        actor: toUser(app.config, actor),
        track,
        comment:
          comment && track
            ? toComment(app.config, comment, { id: userId, isModerator: false }, track.user.id)
            : null,
        read: n.readAt !== null,
        createdAt: n.createdAt.toISOString(),
      };
    }),
    nextCursor,
  };
}

export async function markRead(app: App, userId: string) {
  await app.db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
}
