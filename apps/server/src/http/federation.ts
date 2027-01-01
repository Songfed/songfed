import { t } from "@app/i18n/node";
import type { Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";

import type { App } from "../app.ts";
import { receiveFromFunkwhale } from "../federation/remote/funkwhale.ts";
import { AppError } from "../lib/errors.ts";
import { pageFor } from "./page-links.ts";

const MAX_INBOX_BYTES = 1024 * 1024;

/** Hands a request to Fedify. */
export const federate = (app: App, c: Context, request = c.req.raw) =>
  app.federation.fetch(request, {
    contextData: undefined,
    onNotFound: () => c.json(new AppError("not_found", t("errors.notFound.page")).toBody(), 404),
    onNotAcceptable: async () => {
      // A person opened an ActivityPub address in a browser.
      const page = await pageFor(app, new URL(request.url).pathname);

      return page ? c.redirect(page, 302) : c.text(t("errors.activityPubOnly"), 406);
    },
  });

/** Everything other servers ask for: actors, activities, WebFinger and NodeInfo. */
export function serveFederation(app: App, server: Hono) {
  server.use(
    "/ap/*",
    bodyLimit({
      maxSize: MAX_INBOX_BYTES,
      onError: () => {
        throw new AppError("payload_too_large", t("errors.activityTooLarge"));
      },
    }),
  );
  server.all("/ap/*", async (c) => {
    if (c.req.method !== "POST") {
      return federate(app, c);
    }

    const copy = c.req.raw.clone();
    const response = await federate(app, c);
    const refused = response.status === 401 || response.status === 400;

    return refused && (await receiveFromFunkwhale(app, copy)) ? c.body(null, 202) : response;
  });
  server.all("/.well-known/webfinger", (c) => federate(app, c));
  server.all("/.well-known/nodeinfo", (c) => federate(app, c));
  server.all("/nodeinfo/*", (c) => federate(app, c));
}
