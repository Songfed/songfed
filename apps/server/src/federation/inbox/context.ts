import type { InboxContext } from "@fedify/fedify";
import { type Activity, Audio } from "@fedify/vocab";
import { and, eq, isNull } from "drizzle-orm";

import type { App } from "../../app.ts";
import { tracks, users } from "../../db/schema/index.ts";
import { isUuid } from "../../lib/text.ts";
import { trackColumns, type UserRow } from "../../present/index.ts";
import { INSTANCE_ACTOR_ID } from "../instance.ts";
import { signedLoader } from "../remote/loaders.ts";
import { actorById } from "../remote/people.ts";

export type Ctx = InboxContext<void>;

/** Who sent an activity, saved here. null when they are suspended or can't be fetched. */
export async function sender(app: App, ctx: Ctx, activity: Activity) {
  const loaders = { documentLoader: await signedLoader(ctx) };

  return actorById(app, activity.actorId, () => activity.getActor(loaders), loaders);
}

/** The active local person at an ActivityPub address. */
export async function localUser(app: App, ctx: Ctx, id: URL | null): Promise<UserRow | null> {
  const parsed = id && ctx.parseUri(id);

  if (parsed?.type !== "actor" || parsed.identifier === INSTANCE_ACTOR_ID) {
    return null;
  }

  if (!isUuid(parsed.identifier)) {
    return null;
  }

  const [user] = await app.db
    .select()
    .from(users)
    .where(
      and(
        eq(users.id, parsed.identifier),
        isNull(users.domain),
        isNull(users.deletedAt),
        isNull(users.suspendedAt),
      ),
    );

  return user ?? null;
}

/** A track that is ready and not private, whether it is ours or remote. */
export async function knownTrack(app: App, ctx: Ctx, id: URL | null) {
  if (!id) {
    return null;
  }

  const parsed = ctx.parseUri(id);

  if (parsed && !(parsed.type === "object" && parsed.class === Audio && isUuid(parsed.values.id))) {
    return null;
  }

  const [track] = await app.db
    .select(trackColumns)
    .from(tracks)
    .where(
      parsed?.type === "object" ? eq(tracks.id, parsed.values.id ?? "") : eq(tracks.apId, id.href),
    );

  return track && track.visibility !== "private" && track.state === "ready" ? track : null;
}
