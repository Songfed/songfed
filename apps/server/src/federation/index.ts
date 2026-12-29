import brand from "@app/brand";
import { createFederation, ParallelMessageQueue } from "@fedify/fedify";
import { PostgresKvStore, PostgresMessageQueue } from "@fedify/postgres";
import { eq } from "drizzle-orm";
import type { Sql } from "postgres";

import type { App } from "../app.ts";
import type { Config } from "../config.ts";
import { users } from "../db/schema/index.ts";
import { serveActors } from "./dispatchers/actors.ts";
import { serveFollows, serveOutbox } from "./dispatchers/collections.ts";
import { serveNodeInfo } from "./dispatchers/node-info.ts";
import { serveObjects } from "./dispatchers/objects.ts";
import { eraseRemoteUser } from "./erase.ts";
import { registerInbox } from "./inbox/index.ts";

/** `getApp` breaks the circle: services need the federation, and handlers need the services. */
export function buildFederation(config: Config, sqlClient: Sql, getApp: () => App) {
  const federation = createFederation<void>({
    kv: new PostgresKvStore(sqlClient),
    queue: new ParallelMessageQueue(new PostgresMessageQueue(sqlClient), 8),
    manuallyStartQueue: true,
    origin: config.origin,
    userAgent: { software: `${brand.slug}/${config.version}`, url: config.origin },
    allowPrivateAddress: config.FEDERATION_ALLOW_PRIVATE,
    onOutboxError: (error, activity) =>
      getApp().log.info(
        { err: error, activity: activity?.id?.href },
        "could not deliver an activity",
      ),
  });

  serveActors(federation, getApp);
  serveObjects(federation, getApp);
  serveOutbox(federation, getApp);
  serveFollows(federation, getApp);
  serveNodeInfo(federation, getApp);
  registerInbox(federation, getApp);

  federation.setOutboxPermanentFailureHandler(async (_ctx, { actorIds, statusCode }) => {
    // 410 means that the account or server is gone for good.
    if (statusCode !== 410) return;
    for (const id of actorIds) {
      const [user] = await getApp().db.select().from(users).where(eq(users.apId, id.href));
      if (user) await eraseRemoteUser(getApp(), user);
    }
  });
  return federation;
}
