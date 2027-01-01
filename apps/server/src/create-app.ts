import { type Logger, pino } from "pino";
import postgres from "postgres";

import type { App } from "./app.ts";
import type { Config } from "./config.ts";
import { connect, runMigrations } from "./db/index.ts";
import { announceTrack, withdrawComments } from "./federation/deliver/index.ts";
import { buildFederation } from "./federation/index.ts";
import { ensureInstanceActor } from "./federation/instance.ts";
import { backfillUser } from "./federation/remote/backfill.ts";
import { Jobs } from "./jobs.ts";
import { Cache } from "./lib/cache.ts";
import { RateLimiter } from "./lib/rate-limit.ts";
import { createMailer } from "./mail.ts";
import { deleteExpired } from "./services/auth/cleanup.ts";
import { importFollow } from "./services/follow-lists.ts";
import {
  deleteOldTempDirs,
  drawRemoteWaveform,
  failTrack,
  processTrack,
} from "./services/processing.ts";
import { getSettings } from "./services/settings.ts";
import { deleteOldPlays } from "./services/tracks/plays.ts";
import { verifyLinks } from "./services/users/links.ts";
import { createStorage } from "./storage.ts";

export type Running = { app: App; startWorkers(): void; stop(): Promise<void> };

/** Connects everything. Call `startWorkers` to process jobs and deliveries. */
export async function createApp(
  config: Config,
  log: Logger = pino({ level: config.LOG_LEVEL }),
): Promise<Running> {
  await runMigrations(config.DATABASE_URL);
  const { client, db } = connect(config.DATABASE_URL, config.DATABASE_POOL);
  // Drizzle changes how its client reads dates, so Fedify gets its own.
  const queueClient = postgres(config.DATABASE_URL, { max: 12, onnotice: () => {} });
  const storage = createStorage(config);

  await storage.check();

  const app = {} as App;

  Object.assign(app, {
    config,
    cache: new Cache(),
    db,
    storage,
    log,
    jobs: new Jobs(db, log),
    mailer: createMailer(config, log, async () => (await getSettings(app)).name),
    limiter: new RateLimiter(!config.DISABLE_RATE_LIMITS),
    federation: buildFederation(config, queueClient, () => app),
  } satisfies App);
  await ensureInstanceActor(app);

  const abort = new AbortController();
  let queue: Promise<void> | undefined;
  let daily: NodeJS.Timeout | undefined;

  return {
    app,
    startWorkers() {
      app.jobs.start(
        {
          "process-track": ({ trackId }) => processTrack(app, trackId),
          "remote-waveform": ({ trackId }) => drawRemoteWaveform(app, trackId),
          "backfill-user": ({ userId }) => backfillUser(app, userId),
          "announce-track": ({ trackId }) => announceTrack(app, trackId),
          "withdraw-comments": (gone) => withdrawComments(app, gone),
          "verify-links": ({ userId }) => verifyLinks(app, userId),
          "import-follow": ({ userId, handle }) => importFollow(app, userId, handle),
          "delete-files": async ({ keys }) => {
            for (const key of keys) {
              await app.storage.delete(key);
            }
          },
          "send-mail": (mail) => app.mailer.send(mail),
          cleanup: async () => {
            await deleteExpired(app);
            await deleteOldPlays(app);
            await deleteOldTempDirs();
            await app.jobs.prune();
          },
        },
        config.TRANSCODE_CONCURRENCY,
        { "process-track": ({ trackId }) => failTrack(app, trackId) },
      );
      const cleanup = () =>
        app.jobs
          .add("cleanup", {}, { key: "all" })
          .catch((err) => log.error({ err }, "could not schedule the cleanup"));

      void cleanup();
      daily = setInterval(cleanup, 6 * 3_600_000).unref();
      queue = app.federation.startQueue(undefined, { signal: abort.signal }).catch((err) => {
        if (abort.signal.aborted) {
          return;
        }

        log.fatal({ err }, "the federation queue stopped");
        process.exit(1); // the service manager starts a fresh process
      });
    },
    async stop() {
      clearInterval(daily);
      abort.abort();
      await Promise.race([
        Promise.all([app.jobs.stop(), queue]),
        new Promise((r) => setTimeout(r, 25_000).unref()),
      ]);
      await Promise.all([client.end({ timeout: 5 }), queueClient.end({ timeout: 5 })]);
    },
  };
}
