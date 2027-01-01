import { t, withLanguage } from "@app/i18n/node";
import type { MiddlewareHandler } from "hono";

import type { App } from "../app.ts";
import { AppError } from "../lib/errors.ts";
import { languageOf } from "../services/language.ts";

/** Security headers for every answer, and a line in the log. */
export function addHeadersAndLog({ config, log }: App): MiddlewareHandler {
  return async (c, next) => {
    const start = performance.now();

    await next();
    const { headers, status } = c.res;

    headers.set("x-content-type-options", "nosniff");
    headers.set("referrer-policy", "strict-origin-when-cross-origin");

    if (!headers.has("content-security-policy")) {
      headers.set(
        "content-security-policy",
        "base-uri 'self'; object-src 'none'; form-action 'self'; frame-ancestors 'self'",
      );
    }

    // The web UI lets other websites show its small player, and nothing else.
    const framable = headers.get("content-security-policy")!.includes("frame-ancestors *");

    if (!framable && !headers.has("x-frame-options")) {
      headers.set("x-frame-options", "SAMEORIGIN");
    }

    if (config.secure) {
      headers.set("strict-transport-security", "max-age=31536000");
    }

    const ms = Math.round(performance.now() - start);

    // The path only: query strings can hold tokens.
    log[levelFor(c.req.method, status)](
      { method: c.req.method, path: c.req.path, status, ms },
      "request",
    );
  };
}

function levelFor(method: string, status: number) {
  if (status >= 500) {
    return "error";
  }

  return method === "GET" ? "debug" : "info";
}

/**
 * Browsers send Origin with every write. SameSite cookies are the first
 * defence against other sites; this is the second.
 */
export function refuseForeignWrites({ config }: App): MiddlewareHandler {
  return async (c, next) => {
    const origin = c.req.header("origin");
    const foreign = origin
      ? origin !== config.origin && !sameHost(origin, c.req.header("host"))
      : c.req.header("sec-fetch-site") === "cross-site";

    if (foreign && !["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
      throw new AppError("forbidden", t("errors.foreignRequest"));
    }

    await next();
  };
}

function sameHost(origin: string, host: string | undefined) {
  try {
    return new URL(origin).host === host;
  } catch {
    return false; // "null", from sandboxed pages
  }
}

/** Everything that the handlers say is in the visitor's language. */
export const speakTheirLanguage =
  (app: App): MiddlewareHandler =>
  async (c, next) =>
    withLanguage(await languageOf(app, c), next);
