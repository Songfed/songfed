import { randomBytes } from "node:crypto";
import { PassThrough } from "node:stream";

import { createReadableStreamFromReadable } from "@react-router/node";
import { isbot } from "isbot";
import { renderToPipeableStream } from "react-dom/server";
import { type EntryContext, ServerRouter } from "react-router";

import { isEmbed } from "~/lib/embed";

export const streamTimeout = 10_000;

/** Audio and pictures may come from any connected server; code only ever from this one. */
const policy = (nonce: string, framedBy: string) =>
  [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https: http:",
    "media-src 'self' blob: https: http:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    `frame-ancestors ${framedBy}`,
  ].join("; ");

export default function handleRequest(
  request: Request,
  status: number,
  headers: Headers,
  context: EntryContext,
) {
  const nonce = randomBytes(16).toString("base64");

  headers.set("content-type", "text/html; charset=utf-8");
  headers.set("vary", "Cookie, Accept-Language");

  // Pages carry viewer data, so shared caches must not keep them.
  if (!headers.has("cache-control")) {
    headers.set("cache-control", "private, no-store");
  }

  headers.set("x-content-type-options", "nosniff");
  headers.set("referrer-policy", "strict-origin-when-cross-origin");
  headers.set("permissions-policy", "camera=(), microphone=(), geolocation=()");

  if (import.meta.env.PROD) {
    // The server in front reads this too, before it forbids frames in the older way.
    const framedBy = isEmbed(new URL(request.url).pathname) ? "*" : "'none'";

    headers.set("content-security-policy", policy(nonce, framedBy));
  }

  if (request.method === "HEAD") {
    return new Response(null, { status, headers });
  }

  return new Promise<Response>((resolve, reject) => {
    let shell = false;
    const wait = isbot(request.headers.get("user-agent")) ? "onAllReady" : "onShellReady";
    const timer = setTimeout(() => abort(), streamTimeout + 1000);
    const { pipe, abort } = renderToPipeableStream(
      <ServerRouter context={context} url={request.url} nonce={nonce} />,
      {
        nonce,
        [wait]() {
          shell = true;
          const body = new PassThrough({
            final(done) {
              clearTimeout(timer);
              done();
            },
          });

          pipe(body);
          resolve(new Response(createReadableStreamFromReadable(body), { status, headers }));
        },
        onShellError(err: unknown) {
          clearTimeout(timer);
          reject(err);
        },
        onError(err: unknown) {
          if (shell) {
            console.error(err);
          }
        },
      },
    );
  });
}

/** Expected API answers such as 404 become error pages; only real faults reach the log. */
export function handleError(error: unknown, { request }: { request: Request }) {
  if (!request.signal.aborted) {
    console.error(`${request.method} ${new URL(request.url).pathname}`, error);
  }
}
