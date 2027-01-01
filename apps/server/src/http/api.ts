import { type Endpoint, type EndpointName, endpoints } from "@app/contract";
import { t } from "@app/i18n/node";
import { Hono } from "hono";

import type { App } from "../app.ts";
import { sha256 } from "../lib/crypto.ts";
import { AppError } from "../lib/errors.ts";
import { clientIp } from "./client-ip.ts";
import { handlers } from "./handlers/index.ts";
import { check, readJson } from "./read-input.ts";
import { receiveFile } from "./receive-file.ts";
import { authorize, getViewer, writeSession } from "./session.ts";

/** One route for each entry in the contract: checks, then the handler, then the response shape. */
export function createApi(app: App) {
  const api = new Hono();

  for (const [name, endpoint] of Object.entries(endpoints) as [EndpointName, Endpoint][]) {
    api.on(endpoint.method, endpoint.path, async (c) => {
      const setSession = (token: string | null) => writeSession(app, c, token);
      const { viewer, token } = await getViewer(app, c);

      if (endpoint.auth !== "none" && endpoint.auth !== "optional") {
        authorize(endpoint.auth, viewer);
      }

      if (endpoint.confirmed && app.mailer.enabled && !viewer?.emailVerified) {
        throw new AppError("forbidden", t("errors.confirmEmailFirst"));
      }

      if (viewer && endpoint.method !== "GET") {
        app.limiter.take(`write:${viewer.id}`, 240, 60);
      }

      // Before the file arrives, so a refused upload costs nothing.
      if (viewer && endpoint.upload) {
        app.limiter.take(`upload:${viewer.id}`, 100, 3600);
      }

      const ip = clientIp(app, c);
      const input = {
        app,
        viewer,
        ip,
        token,
        setSession,
        listener: viewer
          ? `user:${viewer.id}`
          : `anon:${sha256(`${ip}|${c.req.header("user-agent") ?? ""}`).slice(0, 32)}`,
        params: check(endpoint.params, c.req.param()),
        query: check(endpoint.query, c.req.query()),
        body: endpoint.body ? check(endpoint.body, await readJson(c)) : undefined,
      };
      // The contract ties each handler to its input; the loop can't express that.
      const handle = handlers[name] as (input: unknown) => Promise<unknown>;
      const result = endpoint.upload
        ? await receiveFile(app, c, endpoint.upload, (file) => handle({ ...input, file }))
        : await handle(input);

      c.header("cache-control", "private, no-store");

      if (!endpoint.response) {
        return c.body(null, 204);
      }

      const shaped = endpoint.response.safeParse(result);

      if (!shaped.success) {
        throw new Error(`${name} broke the contract: ${shaped.error.message}`);
      }

      return c.json(shaped.data as object, endpoint.status ?? 200);
    });
  }

  api.all("*", () => {
    throw new AppError("not_found", t("errors.noEndpoint"));
  });

  return api;
}
