import { Delete, PUBLIC_COLLECTION, Update } from "@fedify/vocab";
import { sql } from "drizzle-orm";

import type { App } from "../../app.ts";
import { users } from "../../db/schema/index.ts";
import { createContext, toActor } from "../objects.ts";
import { getUser, remoteFollowers, remoteUsers } from "./audience.ts";
import { fragment, send } from "./send.ts";

export async function updateActor(app: App, userId: string) {
  const user = await getUser(app, userId);

  if (!user) {
    return;
  }

  const ctx = createContext(app);
  const actor = ctx.getActorUri(userId);

  await send(
    ctx,
    userId,
    await remoteFollowers(app, userId),
    new Update({
      id: fragment(actor, `update-${Date.now()}`),
      actor,
      object: await toActor(app, ctx, user),
      to: PUBLIC_COLLECTION,
    }),
    actor.href,
  );
}

export async function deleteActor(app: App, userId: string) {
  const ctx = createContext(app);
  const actor = ctx.getActorUri(userId);
  // Any known server may hold a copy, even after an unfollow or a block. One person each is enough.
  const audience = await remoteUsers(
    app,
    sql`${users.id} in (
      select distinct on (coalesce(u.shared_inbox, u.inbox)) u.id from ${users} u
      where u.domain is not null and u.suspended_at is null and u.deleted_at is null and u.inbox is not null)`,
  );

  await send(
    ctx,
    userId,
    audience,
    new Delete({ id: fragment(actor, "delete"), actor, object: actor, to: PUBLIC_COLLECTION }),
    actor.href,
  );
}
