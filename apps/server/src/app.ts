import type { Federation } from "@fedify/fedify";
import type { Logger } from "pino";

import type { Config } from "./config.ts";
import type { Db } from "./db/index.ts";
import type { Jobs } from "./jobs.ts";
import type { Cache } from "./lib/cache.ts";
import type { RateLimiter } from "./lib/rate-limit.ts";
import type { Mailer } from "./mail.ts";
import type { Storage } from "./storage.ts";

/** Everything that the services need, passed around as one value. */
export type App = {
  /** Answers that many requests share, for seconds. */
  cache: Cache;
  config: Config;
  db: Db;
  storage: Storage;
  jobs: Jobs;
  mailer: Mailer;
  limiter: RateLimiter;
  federation: Federation<void>;
  log: Logger;
};
