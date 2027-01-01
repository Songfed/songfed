import { Create, Delete, Note, PUBLIC_COLLECTION, Tombstone } from "@fedify/vocab";
import { and, eq, inArray, isNull, type SQL, sql } from "drizzle-orm";

import type { App } from "../../app.ts";
import type { Tx } from "../../db/index.ts";
import { comments, tracks, users } from "../../db/schema/index.ts";
import type { Withdrawal } from "../../jobs.ts";
import { type CommentRow, trackColumns, type TrackRow, type UserRow } from "../../present/index.ts";
import { commentUri, createContext, type Ctx, toNote } from "../objects.ts";
import { getUser, remoteFollowers, remoteUsers, trackAudience } from "./audience.ts";
import { fragment, type Remote, send } from "./send.ts";

/** The author's followers, the track's audience, its owner and whoever is answered. */
async function commentAudience(
  app: App,
  comment: CommentRow,
  track: TrackRow,
  owner: UserRow,
  parentAuthor?: UserRow,
) {
  const people: Remote[] = owner.domain ? [owner] : await trackAudience(app, track);

  // Telling the author's followers would spread the link to an unlisted track.
  if (track.visibility === "public") {
    people.push(...(await remoteFollowers(app, comment.userId)));
  }

  if (parentAuthor?.domain) {
    people.push(parentAuthor);
  }

  return people;
}

export async function createComment(
  app: App,
  comment: CommentRow,
  track: TrackRow,
  owner: UserRow,
  parent?: CommentRow,
) {
  if (track.visibility === "private") {
    return;
  }

  const user = await getUser(app, comment.userId);
  const parentUser = parent && (await getUser(app, parent.userId));

  if (!user) {
    return;
  }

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

  if (!row) {
    return;
  }

  const [parent] = comment.parentId
    ? await app.db.select().from(comments).where(eq(comments.id, comment.parentId))
    : [];
  const people = await commentAudience(
    app,
    comment,
    row.track,
    row.owner,
    parent && (await getUser(app, parent.userId)),
  );

  await sendDelete(createContext(app), comment, people);
}

async function sendDelete(ctx: Ctx, comment: { id: string; userId: string }, people: Remote[]) {
  const uri = commentUri(ctx, { id: comment.id, apId: null });

  await send(
    ctx,
    comment.userId,
    people,
    new Delete({
      id: fragment(uri, "delete"),
      actor: ctx.getActorUri(comment.userId),
      object: new Tombstone({ id: uri, formerType: Note }),
      to: PUBLIC_COLLECTION,
    }),
    uri.href,
  );
}

/**
 * What to tell other servers once a track is gone, and with it the comments that people
 * here left on it. Call before the rows go away. A popular track has thousands, so a job
 * sends them.
 */
export async function planWithdrawal(app: App, tx: Tx, track: TrackRow, where?: SQL) {
  const ours = await tx
    .select({ id: comments.id, userId: comments.userId })
    .from(comments)
    .innerJoin(users, eq(users.id, comments.userId))
    .where(
      and(eq(comments.trackId, track.id), isNull(comments.apId), isNull(users.deletedAt), where),
    );

  if (ours.length === 0) {
    return;
  }

  const owner = await getUser(app, track.userId, tx);
  const people = owner?.domain
    ? await remoteUsers(
        app,
        sql`(${users.id} = ${owner.id} or ${users.id} in (select c.user_id from comments c where c.track_id = ${track.id}))`,
        tx,
      )
    : await trackAudience(app, track, tx);
  // One person on each server is enough.
  const perServer = new Map(
    people.map((person) => [person.sharedInbox ?? person.inbox, person.id]),
  );
  const audience = [...perServer.values()];

  for (let i = 0; i < ours.length; i += 100) {
    await app.jobs.add(
      "withdraw-comments",
      { comments: ours.slice(i, i + 100), audience, public: track.visibility === "public" },
      { tx },
    );
  }
}

export async function withdrawComments(app: App, gone: Withdrawal) {
  const ctx = createContext(app);
  const people = gone.audience.length
    ? await remoteUsers(app, inArray(users.id, gone.audience))
    : [];

  for (const comment of gone.comments) {
    const followers = gone.public ? await remoteFollowers(app, comment.userId) : [];

    await sendDelete(ctx, comment, [...people, ...followers]);
  }
}
