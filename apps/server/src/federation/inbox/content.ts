import { Audio, type Create, type Delete, isActor, Note, type Update, Video } from "@fedify/vocab";
import { and, eq } from "drizzle-orm";

import type { App } from "../../app.ts";
import { comments, tracks, users } from "../../db/schema/index.ts";
import { trackColumns, type UserRow } from "../../present/index.ts";
import { notifyAboutComment, removeComment } from "../../services/comments.ts";
import { hasLocalFollower, isBlocked } from "../../services/social/index.ts";
import { removeTrack } from "../../services/tracks/edit.ts";
import * as deliver from "../deliver/index.ts";
import { eraseRemoteUser } from "../erase.ts";
import { findCommentTarget, persistComment } from "../remote/comments.ts";
import { signedLoader } from "../remote/loaders.ts";
import { persistActor } from "../remote/people.ts";
import { persistTrack } from "../remote/tracks.ts";
import { type Ctx, sender } from "./context.ts";
import { receiveVideo, removeVideo } from "./videos.ts";

export async function onCreate(app: App, ctx: Ctx, create: Create) {
  const author = await sender(app, ctx, create);

  if (!author) {
    return;
  }

  const loaders = { documentLoader: await signedLoader(ctx) };
  const object = await create.getObject(loaders);

  if (object instanceof Note && object.replyTargetId) {
    await receiveComment(app, ctx, object, author);
  } else if (object instanceof Video) {
    await receiveVideo(app, object, author, loaders);
  } else if (object instanceof Audio || object instanceof Note) {
    // Take tracks only from people that someone here follows.
    if (await hasLocalFollower(app, author.id)) {
      await persistTrack(app, object, author, loaders);
    }
  }
}

export async function onUpdate(app: App, ctx: Ctx, update: Update) {
  const author = await sender(app, ctx, update);

  if (!author) {
    return;
  }

  const loaders = { documentLoader: await signedLoader(ctx) };
  const object = await update.getObject(loaders);

  if (!object) {
    return;
  }

  if (isActor(object)) {
    if (object.id?.href === author.apId) {
      await persistActor(app, object, loaders);
    }
  } else if (object instanceof Note && object.replyTargetId) {
    await receiveComment(app, ctx, object, author);
  } else if (object instanceof Video) {
    await receiveVideo(app, object, author, loaders);
  } else if ((object instanceof Audio || object instanceof Note) && object.id) {
    const [known] = await app.db.select().from(tracks).where(eq(tracks.apId, object.id.href));

    if (!known || known.userId !== author.id) {
      return;
    }

    // Removing the audio, or making the post private, takes the track away.
    if (!(await persistTrack(app, object, author, loaders))) {
      await removeTrack(app, known);
    }
  }
}

export async function onDelete(app: App, ctx: Ctx, remove: Delete) {
  const id = remove.objectId?.href;

  if (!id || !remove.actorId) {
    return;
  }

  if (await removeVideo(app, id, remove.actorId)) {
    return;
  }

  const [actor] = await app.db.select().from(users).where(eq(users.apId, remove.actorId.href));

  if (!actor) {
    return;
  }

  if (id === actor.apId) {
    await eraseRemoteUser(app, actor);

    return;
  }

  const [track] = await app.db
    .select(trackColumns)
    .from(tracks)
    .where(and(eq(tracks.apId, id), eq(tracks.userId, actor.id)));

  if (track) {
    await removeTrack(app, track);
  }

  const [comment] = await app.db
    .select()
    .from(comments)
    .where(and(eq(comments.apId, id), eq(comments.userId, actor.id)));

  if (comment) {
    await forward(app, ctx, comment.trackId);
    await removeComment(app, comment);
  }
}

async function receiveComment(app: App, ctx: Ctx, note: Note, author: UserRow) {
  const target = await findCommentTarget(app, ctx, note.replyTargetId);

  if (!target || (await isBlocked(app, author.id, target.owner.id))) {
    return;
  }

  const saved = await app.db.transaction(async (tx) => {
    const result = await persistComment(tx, note, author, target);

    if (result?.created) {
      await notifyAboutComment(app, result.comment, target.owner.id, target.parent?.userId, tx);
    }

    return result;
  });

  if (saved) {
    await forward(app, ctx, target.track.id);
  }
}

/** Passes a comment on a local track to its other remote listeners, who don't follow the author. */
async function forward(app: App, ctx: Ctx, trackId: string) {
  const [row] = await app.db
    .select({ ownerId: users.id, domain: users.domain, announcedAt: tracks.announcedAt })
    .from(tracks)
    .innerJoin(users, eq(users.id, tracks.userId))
    .where(eq(tracks.id, trackId));

  // Followers don't know an unlisted track, and must not get its address this way.
  if (!row || row.domain || !row.announcedAt) {
    return;
  }

  const people = await deliver.remoteFollowers(app, row.ownerId);
  const recipients = deliver.toRecipients(people);

  if (recipients.length === 0) {
    return;
  }

  await ctx.forwardActivity({ identifier: row.ownerId }, recipients, {
    skipIfUnsigned: true,
    preferSharedInbox: true,
  });
}
