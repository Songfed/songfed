import { Audio, Note } from "@fedify/vocab";
import { eq } from "drizzle-orm";

import type { App } from "../../app.ts";
import type { Tx } from "../../db/index.ts";
import { comments, tracks, users } from "../../db/schema/index.ts";
import { isUuid } from "../../lib/text.ts";
import type { CommentRow, TrackRow, UserRow } from "../../present/index.ts";
import type { Ctx } from "../objects.ts";
import { readComment } from "./comment-text.ts";
import { addressing, pageOf, text } from "./read.ts";

export type CommentTarget = { track: TrackRow; owner: UserRow; parent: CommentRow | null };

/** What a reply answers, when that is a track or comment known here. */
export async function findCommentTarget(
  app: App,
  ctx: Ctx,
  target: URL | null,
): Promise<CommentTarget | null> {
  if (!target) {
    return null;
  }

  const local = ctx.parseUri(target);

  if (local && !(local.type === "object" && isUuid(local.values.id))) {
    return null;
  }

  const byId = (table: typeof tracks | typeof comments) =>
    local?.type === "object" ? eq(table.id, local.values.id ?? "") : eq(table.apId, target.href);
  const isAudio = local?.type !== "object" || local.class === Audio;
  const isNote = local?.type !== "object" || local.class === Note;
  let [track] = isAudio ? await app.db.select().from(tracks).where(byId(tracks)) : [];
  let parent: CommentRow | null = null;

  if (!track && isNote) {
    parent = (await app.db.select().from(comments).where(byId(comments)))[0] ?? null;

    if (parent) {
      [track] = await app.db.select().from(tracks).where(eq(tracks.id, parent.trackId));
    }
  }

  if (!track || track.visibility === "private") {
    return null;
  }

  const [owner] = await app.db.select().from(users).where(eq(users.id, track.userId));

  return owner ? { track, owner, parent } : null;
}

export async function persistComment(
  db: Tx,
  note: Note,
  author: UserRow,
  target: CommentTarget,
): Promise<{ comment: CommentRow; created: boolean } | null> {
  if (!note.id || !addressing(note) || note.attributionId?.href !== author.apId) {
    return null;
  }

  if (note.id.host !== new URL(author.apId ?? "").host) {
    return null;
  }

  const content = readComment(text(note.content, 50_000), target.track.durationMs);

  if (!content.text) {
    return null;
  }

  const [known] = await db.select().from(comments).where(eq(comments.apId, note.id.href));

  if (known) {
    if (known.userId !== author.id) {
      return null;
    }

    const [comment] = await db
      .update(comments)
      .set(content)
      .where(eq(comments.id, known.id))
      .returning();

    return comment ? { comment, created: false } : null;
  }

  const [comment] = await db
    .insert(comments)
    .values({
      ...content,
      trackId: target.track.id,
      userId: author.id,
      parentId: target.parent ? (target.parent.parentId ?? target.parent.id) : null,
      apId: note.id.href,
      url: pageOf(note),
      createdAt: new Date(Math.min(note.published?.epochMilliseconds ?? Date.now(), Date.now())),
    })
    .onConflictDoNothing()
    .returning();

  return comment ? { comment, created: true } : null;
}
