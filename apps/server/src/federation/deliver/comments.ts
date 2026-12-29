import { Create, Delete, Note, PUBLIC_COLLECTION, Tombstone } from "@fedify/vocab";
import { eq } from "drizzle-orm";

import type { App } from "../../app.ts";
import { comments, tracks, users } from "../../db/schema/index.ts";
import { type CommentRow, trackColumns, type TrackRow, type UserRow } from "../../present/index.ts";
import { commentUri, createContext, toNote } from "../objects.ts";
import { getUser, remoteFollowers, trackAudience } from "./audience.ts";
import { fragment, send } from "./send.ts";

/** The author's followers, the track's audience, its owner and whoever is answered. */
async function commentAudience(
  app: App,
  comment: CommentRow,
  track: TrackRow,
  owner: UserRow,
  parentAuthor?: UserRow,
) {
  return [
    // Telling the author's followers would spread the link to an unlisted track.
    ...(track.visibility === "public" ? await remoteFollowers(app, comment.userId) : []),
    ...(owner.domain ? [owner] : await trackAudience(app, track)),
    ...(parentAuthor?.domain ? [parentAuthor] : []),
  ];
}

export async function createComment(
  app: App,
  comment: CommentRow,
  track: TrackRow,
  owner: UserRow,
  parent?: CommentRow,
) {
  if (track.visibility === "private") return;
  const user = await getUser(app, comment.userId);
  const parentUser = parent && (await getUser(app, parent.userId));
  if (!user) return;
  const ctx = createContext(app);
  const object = toNote(app, ctx, {
    comment,
    user,
    track,
    owner,
    parent: parent && parentUser ? { comment: parent, user: parentUser } : null,
  });
  await send(
    ctx,
    user.id,
    await commentAudience(app, comment, track, owner, parentUser),
    new Create({
      id: fragment(commentUri(ctx, comment), "create"),
      actor: ctx.getActorUri(user.id),
      object,
      published: object.published,
      tos: object.toIds,
      ccs: object.ccIds,
    }),
    commentUri(ctx, comment).href,
  );
}

export async function deleteComment(app: App, comment: CommentRow) {
  const [row] = await app.db
    .select({ track: trackColumns, owner: users })
    .from(tracks)
    .innerJoin(users, eq(users.id, tracks.userId))
    .where(eq(tracks.id, comment.trackId));
  if (!row) return;
  const [parent] = comment.parentId
    ? await app.db.select().from(comments).where(eq(comments.id, comment.parentId))
    : [];
  const ctx = createContext(app);
  const uri = commentUri(ctx, comment);
  await send(
    ctx,
    comment.userId,
    await commentAudience(
      app,
      comment,
      row.track,
      row.owner,
      parent && (await getUser(app, parent.userId)),
    ),
    new Delete({
      id: fragment(uri, "delete"),
      actor: ctx.getActorUri(comment.userId),
      object: new Tombstone({ id: uri, formerType: Note }),
      to: PUBLIC_COLLECTION,
    }),
    uri.href,
  );
}
