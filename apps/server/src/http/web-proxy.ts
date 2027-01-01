import { Readable } from "node:stream";

import brand from "@app/brand";
import type { Context } from "hono";
import { Agent, request } from "undici";

import type { App } from "../app.ts";
import { escapeHtml } from "../lib/text.ts";
import { clientIp } from "./client-ip.ts";

const HOP_BY_HOP = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "host",
  "expect",
]);

const agent = new Agent({ connect: { timeout: 5000 }, headersTimeout: 30_000 });

/** Hands a request to the web UI, which has no address of its own. */
export async function proxyToWeb(app: App, c: Context): Promise<Response> {
  const { pathname, search } = new URL(c.req.url);
  // Set as parts, not as a relative address: "//10.0.0.1/" would name another host.
  const target = new URL(app.config.WEB_ORIGIN);

  target.pathname = pathname;
  target.search = search;
  const headers: Record<string, string> = {};

  c.req.raw.headers.forEach((value, name) => {
    if (!HOP_BY_HOP.has(name)) {
      headers[name] = value;
    }
  });
  headers["x-forwarded-for"] = clientIp(app, c);
  headers["x-forwarded-host"] = app.config.domain;
  headers["x-forwarded-proto"] = app.config.secure ? "https" : "http";

  try {
    const upstream = await request(target, {
      dispatcher: agent,
      method: c.req.method as "GET",
      headers,
      body: c.req.raw.body ? Readable.fromWeb(c.req.raw.body as never) : null,
      signal: c.req.raw.signal,
    });
    const out = new Headers();

    for (const [name, value] of Object.entries(upstream.headers)) {
      if (HOP_BY_HOP.has(name) || value === undefined) {
        continue;
      }

      for (const item of Array.isArray(value) ? value : [value]) {
        out.append(name, item);
      }
    }

    const empty = c.req.method === "HEAD" || [204, 205, 304].includes(upstream.statusCode);

    if (empty) {
      await upstream.body.dump();
    }

    return new Response(empty ? null : (Readable.toWeb(upstream.body) as ReadableStream), {
      status: upstream.statusCode,
      headers: out,
    });
  } catch (error) {
    // The visitor left before the page was ready. Nobody reads this answer.
    if (c.req.raw.signal.aborted) {
      return new Response(null, { status: 499 });
    }

    app.log.warn({ err: error }, "the web UI did not answer");

    return c.html(
      `<!doctype html><meta charset="utf-8"><title>${escapeHtml(brand.name)}</title><p>${escapeHtml(brand.name)} is starting or has a problem. Reload in a moment.</p>`,
      502,
    );
  }
}
