import { Announce, Follow, Like, type Object as APObject, type Undo } from "@fedify/vocab";
import { and, eq, type SQL } from "drizzle-orm";

import type { App } from "../../app.ts";
import { follows, likes, reposts, tracks } from "../../db/schema/index.ts";
import { withdraw } from "../../services/notifications.ts";
import { type Ctx, knownTrack, localUser, sender } from "./context.ts";

/** Undo usually carries the whole activity. Its id alone also works. */
export async function onUndo(app: App, ctx: Ctx, undo: Undo) {
  const actor = await sender(app, ctx, undo);

  if (!actor) {
    return;
  }

  const id = undo.objectId?.href;
  const object = await undo.getObject({ suppressError: true }).catch(() => null);

  if (object && !belongsTo(object, actor.apId)) {
    return;
  }

  if (object instanceof Follow) {
    const target = await localUser(app, ctx, object.objectId);

    await undoFollow(app, actor.id, target ? eq(follows.followeeId, target.id) : byId(follows, id));
  } else if (!object) {
    await undoFollow(app, actor.id, byId(follows, id));
  }

  for (const [Type, table, type] of [
    [Like, likes, "like"],
    [Announce, reposts, "repost"],
  ] as const) {
    if (object && !(object instanceof Type)) {
      continue;
    }

    const track = object ? await knownTrack(app, ctx, object.objectId) : null;
    const match = track ? eq(table.trackId, track.id) : byId(table, id);

    await undoReaction(app, actor.id, table, type, match);
  }
}

const byId = (table: typeof follows | typeof likes | typeof reposts, id: string | undefined) =>
  id ? eq(table.apId, id) : undefined;

/** False when the undone activity names someone else as its actor. */
function belongsTo(object: APObject, actorApId: string | null) {
  if (!("actorId" in object) || !object.actorId) {
    return true;
  }

  return (object.actorId as URL).href === actorApId;
}

async function undoFollow(app: App, actorId: string, match: SQL | undefined) {
  if (!match) {
    return;
  }

  const gone = await app.db
    .delete(follows)
    .where(and(eq(follows.followerId, actorId), match))
    .returning();

  for (const row of gone) {
    for (const type of ["follow", "follow_request"] as const) {
      await withdraw(app, { userId: row.followeeId, actorId, type });
    }
  }
}

async function undoReaction(
  app: App,
  actorId: string,
  table: typeof likes | typeof reposts,
  type: "like" | "repost",
  match: SQL | undefined,
) {
  if (!match) {
    return;
  }

  const gone = await app.db
    .delete(table)
    .where(and(eq(table.userId, actorId), match))
    .returning();

  for (const { trackId } of gone) {
    const [owned] = await app.db
      .select({ userId: tracks.userId })
      .from(tracks)
      .where(eq(tracks.id, trackId));

    if (owned) {
      await withdraw(app, { userId: owned.userId, actorId, type, trackId });
    }
  }
}
