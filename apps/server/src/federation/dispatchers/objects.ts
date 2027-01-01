import type { Federation } from "@fedify/fedify";
import { Audio, Note, Tombstone } from "@fedify/vocab";
import { and, eq, isNull, ne } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import type { App } from "../../app.ts";
import { comments, tombstones, tracks, users } from "../../db/schema/index.ts";
import { isUuid } from "../../lib/text.ts";
import { type CommentRow, trackColumns, trackWithUser } from "../../present/index.ts";
import { instant, toAudio, toNote } from "../objects.ts";

/** Tracks and comments, each at an address of its own. */
export function serveObjects(federation: Federation<void>, getApp: () => App) {
  federation.setObjectDispatcher(Audio, "/ap/tracks/{id}", async (ctx, { id }) => {
    if (!isUuid(id)) {
      return null;
    }

    const app = getApp();
    const [row] = await app.db
      .select(trackWithUser)
      .from(tracks)
      .innerJoin(users, eq(users.id, tracks.userId))
      .where(
        and(
          eq(tracks.id, id),
          isNull(tracks.apId),
          eq(tracks.state, "ready"),
          ne(tracks.visibility, "private"),
          isNull(users.suspendedAt),
        ),
      );

    if (row) {
      return toAudio(app, ctx, row.track, row.user);
    }

    return tombstone(app, ctx.getObjectUri(Audio, { id }), Audio, id);
  });

  federation.setObjectDispatcher(Note, "/ap/comments/{id}", async (ctx, { id }) => {
    if (!isUuid(id)) {
      return null;
    }

    const app = getApp();
    const owners = alias(users, "owners");
    const [row] = await app.db
      .select({ comment: comments, user: users, track: trackColumns, owner: owners })
      .from(comments)
      .innerJoin(users, eq(users.id, comments.userId))
      .innerJoin(tracks, eq(tracks.id, comments.trackId))
      .innerJoin(owners, eq(owners.id, tracks.userId))
      .where(
        and(
          eq(comments.id, id),
          isNull(comments.apId),
          ne(tracks.visibility, "private"),
          isNull(users.suspendedAt),
        ),
      );

    if (row) {
      const [parent] = row.comment.parentId
        ? await app.db
            .select({ comment: comments, user: users })
            .from(comments)
            .innerJoin(users, eq(users.id, comments.userId))
            .where(eq(comments.id, row.comment.parentId))
        : [];

      return toNote(app, ctx, {
        ...row,
        parent: (parent as { comment: CommentRow; user: typeof row.user } | undefined) ?? null,
      });
    }

    return tombstone(app, ctx.getObjectUri(Note, { id }), Note, id);
  });
}

/** What stays at the address of something deleted. */
async function tombstone(app: App, uri: URL, formerType: typeof Audio | typeof Note, id: string) {
  const [gone] = await app.db.select().from(tombstones).where(eq(tombstones.id, id));

  return gone ? new Tombstone({ id: uri, formerType, deleted: instant(gone.deletedAt) }) : null;
}
