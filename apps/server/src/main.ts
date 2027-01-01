import type { Server } from "node:http";

import { serve } from "@hono/node-server";
import { configure } from "@logtape/logtape";
import { pino } from "pino";

import { loadConfig } from "./config.ts";
import { createApp } from "./create-app.ts";
import { createServer } from "./http/server.ts";

const config = loadConfig();
const log = pino({ level: config.LOG_LEVEL });

// Fedify logs through LogTape; send what matters to the same place.
await configure({
  sinks: {
    pino: ({ level, category, message, properties }) => {
      const method = level === "warning" ? "warn" : level;

      log[method](
        { category: category.join("."), err: properties.error },
        message.map(String).join(""),
      );
    },
  },
  loggers: [
    // At debug level it also tells why a signature was refused.
    {
      category: "fedify",
      sinks: ["pino"],
      lowestLevel: ["debug", "trace"].includes(config.LOG_LEVEL) ? "debug" : "warning",
    },
    { category: ["logtape", "meta"], sinks: ["pino"], lowestLevel: "error" },
  ],
});

const running = await createApp(config, log);

running.startWorkers();
const server = serve(
  { fetch: createServer(running.app).fetch, hostname: config.HOST, port: config.PORT },
  () => log.info({ url: config.origin, port: config.PORT }, "ready"),
) as Server;

server.requestTimeout = 60 * 60_000; // large uploads on slow lines
server.headersTimeout = 30_000;
// Longer than reverse proxies keep idle connections (Caddy: 2 minutes), or they reuse a closed one.
server.keepAliveTimeout = 125_000;

let stopping = false;

async function stop(signal: string) {
  if (stopping) {
    return;
  }

  stopping = true;
  log.info({ signal }, "stopping");
  server.close();
  server.closeIdleConnections();
  setTimeout(() => server.closeAllConnections(), 5000).unref();
  await running.stop();
  process.exit(0);
}
process.on("SIGTERM", () => void stop("SIGTERM"));
process.on("SIGINT", () => void stop("SIGINT"));
