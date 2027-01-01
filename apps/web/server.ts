/**
 * Production server for the built UI: static files, then pages.
 * The backend sits in front and sends everything it does not own here.
 */
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import {
  createServer,
  type IncomingMessage,
  request as proxyRequest,
  type ServerResponse,
} from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { createRequestListener } from "@react-router/node";
import type { ServerBuild } from "react-router";

const root = fileURLToPath(new URL("./build/client", import.meta.url));
// A plain string, because the file exists only after `pnpm build`.
const built: string = "./build/server/index.js";
const build = (await import(built)) as ServerBuild;
const pages = createRequestListener({ build, mode: "production" });
const api = new URL(process.env.API_ORIGIN ?? "http://127.0.0.1:3000");
const types: Record<string, string> = {
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json",
};

async function serveFile(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
): Promise<boolean> {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return false;
  }

  let file: string;

  try {
    file = normalize(join(root, decodeURIComponent(path)));
  } catch {
    return false;
  }

  if (!file.startsWith(root + sep)) {
    return false;
  }

  const info = await stat(file).catch(() => null);

  if (!info?.isFile()) {
    return false;
  }

  const etag = `"${info.size.toString(36)}-${Math.floor(info.mtimeMs).toString(36)}"`;

  res.setHeader("etag", etag);
  res.setHeader("x-content-type-options", "nosniff");
  // Names under /assets carry a content hash, so they never change.
  res.setHeader(
    "cache-control",
    path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "public, max-age=3600",
  );

  // Some websites put the player in a frame without an origin. Its code and fonts then come from "outside".
  if (path.startsWith("/assets/")) {
    res.setHeader("access-control-allow-origin", "*");
  }

  if (req.headers["if-none-match"] === etag) {
    res.writeHead(304).end();

    return true;
  }

  res.writeHead(200, {
    "content-type": types[extname(file)] ?? "application/octet-stream",
    "content-length": info.size,
  });

  if (req.method === "HEAD") {
    res.end();
  } else {
    createReadStream(file)
      .on("error", () => res.destroy())
      .pipe(res);
  }

  return true;
}

/** Only used when someone opens this server directly instead of through the backend. */
function forward(req: IncomingMessage, res: ServerResponse) {
  const up = proxyRequest(
    new URL(req.url!, api),
    { method: req.method, headers: req.headers },
    (r) => {
      res.writeHead(r.statusCode ?? 502, r.headers);
      r.pipe(res);
    },
  );

  up.on("error", () => {
    if (!res.headersSent) {
      res.writeHead(502, { "content-type": "application/json" });
    }

    res.end(
      '{"error":{"code":"internal","message":"The server is not answering. Try again in a moment."}}',
    );
  });
  res.on("close", () => up.destroy());
  req.pipe(up);
}

const server = createServer(async (req, res) => {
  const path = (req.url ?? "/").split("?")[0]!;

  if (path === "/healthz") {
    return void res.writeHead(200, { "content-type": "text/plain" }).end("ok");
  }

  if (/^\/(api|media)\//.test(path)) {
    // The backend keeps these to itself, so one that comes from it would go in circles.
    if (req.headers["x-forwarded-host"]) {
      return void res.writeHead(404, { "content-type": "text/plain" }).end("Not found");
    }

    return forward(req, res);
  }

  if (await serveFile(req, res, path)) {
    return;
  }

  if (path.startsWith("/assets/")) {
    return void res.writeHead(404, { "cache-control": "no-store" }).end();
  }

  pages(req, res);
});

const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? "127.0.0.1";

server.listen(port, host, () =>
  console.log(`Web UI on http://${host}:${port}, API at ${api.origin}`),
);

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
    server.closeIdleConnections();
  });
}
