import brand from "@app/brand";
import { createFederation, ParallelMessageQueue } from "@fedify/fedify";
import { PostgresKvStore, PostgresMessageQueue } from "@fedify/postgres";
import type { Sql } from "postgres";

import type { App } from "../app.ts";
import type { Config } from "../config.ts";
import { serveActors } from "./dispatchers/actors.ts";
import { serveFollows, serveOutbox } from "./dispatchers/collections.ts";
import { serveNodeInfo } from "./dispatchers/node-info.ts";
import { serveObjects } from "./dispatchers/objects.ts";
import { eraseIfGone } from "./erase.ts";
import { registerInbox } from "./inbox/index.ts";

/**
 * Every kind of message has its own queue. Sending waits up to 30 seconds for a server
 * that doesn't answer, so it has many workers and never holds up what comes in.
 */
function queues(sqlClient: Sql) {
  const queue = (workers: number, name?: string) =>
    new ParallelMessageQueue(
      new PostgresMessageQueue(
        sqlClient,
        name ? { tableName: `fedify_${name}`, channelName: `fedify_${name}` } : {},
      ),
      workers,
    );

  // Sending keeps the default table, which held every kind of message before. Idle workers all
  // reach for the same next message, so more than about 32 make sending slower: with 50, it sent
  // 130 a second to servers that answer at once, and with 32 it sends 420.
  return { inbox: queue(8, "inbox"), fanout: queue(2, "fanout"), outbox: queue(32) };
}

/** `getApp` breaks the circle: services need the federation, and handlers need the services. */
export function buildFederation(config: Config, sqlClient: Sql, getApp: () => App) {
  const federation = createFederation<void>({
    kv: new PostgresKvStore(sqlClient),
    queue: queues(sqlClient),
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

  federation.setOutboxPermanentFailureHandler(async (ctx, { actorIds, statusCode }) => {
    if (statusCode === 410) {
      await eraseIfGone(getApp(), ctx, actorIds);
    }
  });

  return federation;
}
