import { verifyRequest } from "@fedify/fedify";
import { and, eq, inArray } from "drizzle-orm";

import type { App } from "../../app.ts";
import { follows, tracks, users } from "../../db/schema/index.ts";
import { httpUrl, isUuid } from "../../lib/text.ts";
import { trackColumns, type UserRow } from "../../present/index.ts";
import { removeTrack } from "../../services/tracks/edit.ts";
import { createContext, type Ctx } from "../objects.ts";
import { queueBackfill } from "./backfill.ts";

/**
 * Handles two messages from Funkwhale that Fedify refuses for their form: an
 * Accept with ids that it makes up under our address, and a Delete with a list of ids.
 * They count only when properly signed by the actor they name.
 */
export async function receiveFromFunkwhale(app: App, request: Request): Promise<boolean> {
  const activity = await request
    .clone()
    .json()
    .catch(() => null);

  if (activity?.type !== "Accept" && activity?.type !== "Delete") {
    return false;
  }

  if (typeof activity.actor !== "string" || activity.actor.includes("\0")) {
    return false;
  }

  const [actor] = await app.db.select().from(users).where(eq(users.apId, activity.actor));

  if (!actor?.domain || actor.suspendedAt || actor.deletedAt) {
    return false;
  }

  const ctx = createContext(app);
  const { documentLoader, contextLoader } = ctx;
  const key = await verifyRequest(request, { documentLoader, contextLoader });

  if (key?.ownerId?.href !== actor.apId) {
    return false;
  }

  return activity.type === "Accept"
    ? receiveAccept(app, ctx, actor, activity.object?.actor)
    : receiveDelete(app, actor, activity.object?.id);
}

async function receiveAccept(app: App, ctx: Ctx, actor: UserRow, followerId?: string) {
  const follower = httpUrl(followerId);
  const parsed = follower ? ctx.parseUri(new URL(follower)) : null;

  if (parsed?.type !== "actor" || !isUuid(parsed.identifier)) {
    return false;
  }

  const mine = and(eq(follows.followerId, parsed.identifier), eq(follows.followeeId, actor.id));
  const [follow] = await app.db.update(follows).set({ accepted: true }).where(mine).returning();

  if (follow) {
    await queueBackfill(app, actor);
  }

  return follow !== undefined;
}

/** The object's id is one address or a list of them. */
async function receiveDelete(app: App, actor: UserRow, objectId?: string | string[]) {
  const ids = [objectId]
    .flat()
    .slice(0, 100)
    .filter((id): id is string => httpUrl(id) !== null);
  const known = await app.db
    .select(trackColumns)
    .from(tracks)
    .where(and(inArray(tracks.apId, ids), eq(tracks.userId, actor.id)));

  for (const track of known) {
    await removeTrack(app, track);
  }

  return true;
}
