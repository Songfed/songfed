import { API_PREFIX, buildOpenApi } from "@app/contract";
import { t } from "@app/i18n/node";
import { sql } from "drizzle-orm";
import { Hono } from "hono";

import type { App } from "../app.ts";
import { AppError } from "../lib/errors.ts";
import { getSettings } from "../services/settings.ts";
import { createApi } from "./api.ts";
import { federate, serveFederation } from "./federation.ts";
import { createFeeds } from "./feeds.ts";
import { createMedia } from "./media.ts";
import { addHeadersAndLog, refuseForeignWrites, speakTheirLanguage } from "./middleware.ts";
import { activityPubFor } from "./page-links.ts";
import { proxyToWeb } from "./web-proxy.ts";

const ACTIVITY_JSON = /application\/(activity\+json|ld\+json)/i;

export function createServer(app: App) {
  const { config } = app;
  const server = new Hono();

  server.use(addHeadersAndLog(app));
  server.onError((error, c) => {
    if (error instanceof AppError) {
      for (const [name, value] of Object.entries(error.headers ?? {})) {
        c.header(name, value);
      }

      c.header("cache-control", "no-store");

      return c.json(error.toBody(), error.status as 400);
    }

    app.log.error({ err: error, method: c.req.method, path: c.req.path }, "request failed");

    return c.json(new AppError("internal", t("errors.internal")).toBody(), 500);
  });

  server.get("/healthz", (c) => c.json({ ok: true }));
  server.get("/readyz", async (c) => {
    try {
      await app.db.execute(sql`select 1`);

      return c.json({ ok: true });
    } catch {
      return c.json({ ok: false }, 503);
    }
  });

  server.get("/api/openapi.json", async (c) => {
    const { name, description } = await getSettings(app);

    c.header("access-control-allow-origin", "*");
    const document = await app.cache.get(`openapi:${name}:${description}`, 3600, async () =>
      buildOpenApi({
        title: `${name} API`,
        description,
        version: config.version,
        serverUrl: config.origin,
      }),
    );

    return c.json(document);
  });

  server.use("/api/*", speakTheirLanguage(app));
  server.use("/media/*", speakTheirLanguage(app));
  server.use(`${API_PREFIX}/*`, refuseForeignWrites(app));
  server.route(API_PREFIX, createApi(app));
  server.route("/media", createMedia(app));
  server.route("/", createFeeds(app));
  // Other API versions, as clients of Mastodon or Funkwhale try. The web UI would send them back here.
  server.all("/api/*", () => {
    throw new AppError("not_found", t("errors.noEndpoint"));
  });

  serveFederation(app, server);

  server.all("*", async (c) => {
    // Pasting a profile or track link into Mastodon's search asks for that page as JSON.
    if (
      c.req.path.startsWith("/@") &&
      c.req.method === "GET" &&
      ACTIVITY_JSON.test(c.req.header("accept") ?? "")
    ) {
      const uri = await activityPubFor(app, c.req.path);

      if (!uri) {
        return c.json(new AppError("not_found", t("errors.notFound.page")).toBody(), 404);
      }

      return federate(
        app,
        c,
        new Request(uri, { headers: { accept: "application/activity+json" } }),
      );
    }

    return proxyToWeb(app, c);
  });

  return server;
}
