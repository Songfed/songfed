import type { CommentCreate } from "@app/contract";
import { t } from "@app/i18n/node";
import { and, asc, desc, eq, isNull, type SQL, sql } from "drizzle-orm";

import type { App } from "../app.ts";
import { inserted, type Tx } from "../db/index.ts";
import { comments, tombstones, tracks, users } from "../db/schema/index.ts";
import * as deliver from "../federation/deliver/index.ts";
import {
  afterKeyset,
  decodeOffset,
  encodeKeyset,
  encodeOffset,
  type PageInput,
  paginate,
} from "../lib/cursor.ts";
import { AppError, invalidField, notFound } from "../lib/errors.ts";
import { textToHtml } from "../lib/text.ts";
import { activeUser, type CommentRow, notBlocked, notMuted, toComment } from "../present/index.ts";
import type { Viewer } from "./auth/sessions.ts";
import { notify } from "./notifications.ts";
import { assertNotBlocked } from "./social/index.ts";
import { findTrack } from "./tracks/find.ts";

type ListInput = PageInput & { sort: "newest" | "oldest" | "timestamp" };

export async function listComments(
  app: App,
  trackId: string,
  viewer: Viewer | null,
  { cursor, limit, sort }: ListInput,
) {
  const { track } = await findTrack(app, trackId, viewer?.id ?? null);
  const query = app.db
    .select({ comment: comments, user: users, at: comments.createdAt, id: comments.id })
    .from(comments)
    .innerJoin(users, eq(users.id, comments.userId))
    .$dynamic();
  const viewerId = viewer?.id ?? null;
  const base = and(
    eq(comments.trackId, trackId),
    activeUser,
    notBlocked(viewerId),
    notMuted(viewerId),
  );
  let result: { items: Awaited<typeof query>; nextCursor: string | null };

  if (sort === "timestamp") {
    const offset = decodeOffset(cursor);
    const rows = await query
      .where(base)
      .orderBy(
        sql`${comments.timestampMs} asc nulls last`,
        asc(comments.createdAt),
        asc(comments.id),
      )
      .offset(offset)
      .limit(limit + 1);

    result = paginate(rows, limit, () => encodeOffset(offset + limit));
  } else {
    const order = sort === "newest" ? desc : asc;
    const rows = await query
      .where(
        and(
          base,
          afterKeyset(
            cursor,
            comments.createdAt,
            comments.id,
            sort === "newest" ? "older" : "newer",
          ),
        ),
      )
      .orderBy(order(comments.createdAt), order(comments.id))
      .limit(limit + 1);

    result = paginate(rows, limit, encodeKeyset);
  }

  return {
    items: result.items.map((row) => toComment(app.config, row, viewer, track.userId)),
    nextCursor: result.nextCursor,
  };
}

export async function createComment(
  app: App,
  trackId: string,
  viewer: Viewer,
  input: CommentCreate,
) {
  const { track, user: owner } = await findTrack(app, trackId, viewer.id);

  await assertNotBlocked(app, viewer.id, owner.id);

  if (
    input.timestampMs !== null &&
    track.durationMs !== null &&
    input.timestampMs > track.durationMs
  ) {
    throw invalidField("timestampMs", t("errors.trackShorter"));
  }

  let parent: CommentRow | undefined;

  if (input.parentId) {
    [parent] = await app.db
      .select()
      .from(comments)
      .where(and(eq(comments.id, input.parentId), eq(comments.trackId, trackId)));

    if (!parent) {
      throw notFound("comment");
    }

    await assertNotBlocked(app, viewer.id, parent.userId);
  }

  const comment = inserted(
    await app.db
      .insert(comments)
      .values({
        trackId,
        userId: viewer.id,
        parentId: parent ? (parent.parentId ?? parent.id) : null,
        text: input.text,
        html: textToHtml(input.text),
        timestampMs: input.timestampMs,
      })
      .returning(),
  );

  await notifyAboutComment(app, comment, owner.id, parent?.userId);
  await deliver.createComment(app, comment, track, owner, parent);
  const [user] = await app.db.select().from(users).where(eq(users.id, viewer.id));

  if (!user) {
    throw notFound("user");
  }

  return toComment(app.config, { comment, user }, viewer, owner.id);
}

export async function notifyAboutComment(
  app: App,
  comment: CommentRow,
  ownerId: string,
  parentAuthorId?: string,
  tx: Tx = app.db,
) {
  const about = { actorId: comment.userId, trackId: comment.trackId, commentId: comment.id };

  if (parentAuthorId) {
    await notify(app, { ...about, userId: parentAuthorId, type: "reply" }, tx);
  }

  if (ownerId !== parentAuthorId) {
    await notify(app, { ...about, userId: ownerId, type: "comment" }, tx);
  }
}

export async function deleteComment(app: App, id: string, viewer: Viewer) {
  const [row] = await app.db
    .select({ comment: comments, ownerId: tracks.userId })
    .from(comments)
    .innerJoin(tracks, eq(tracks.id, comments.trackId))
    .where(eq(comments.id, id));

  if (!row) {
    throw notFound("comment");
  }

  if (viewer.id !== row.comment.userId && viewer.id !== row.ownerId && !viewer.isModerator) {
    throw new AppError("forbidden", t("errors.deleteCommentForbidden"));
  }

  await removeComment(app, row.comment);
}

/** Makes the addresses of these comments, those by people here, answer 410 from now on. */
export const buryComments = (tx: Tx, where: SQL) =>
  tx.execute(sql`
    insert into ${tombstones} (id, type)
    select c.id, 'comment' from ${comments} c where (${where}) and c.ap_id is null
    on conflict do nothing`);

/** Deletes a comment and its replies. Tells other servers about each one that is ours. */
export async function removeComment(app: App, comment: CommentRow) {
  const replies = await app.db
    .select()
    .from(comments)
    .where(and(eq(comments.parentId, comment.id), isNull(comments.apId)));

  const ours = comment.apId ? replies : [...replies, comment];

  for (const gone of ours) {
    await deliver.deleteComment(app, gone);
  }

  await app.db.transaction(async (tx) => {
    // Replies by local users go too, and must answer 410 as well.
    await buryComments(tx, sql`c.id = ${comment.id} or c.parent_id = ${comment.id}`);
    await tx.delete(comments).where(eq(comments.id, comment.id));
  });
}
