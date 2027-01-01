/**
 * A stand-in for the backend, for building and testing the UI alone.
 * Requests and responses go through the contract's own schemas, so it cannot drift from the
 * real API. Everything is in memory; POST /__reset puts it back.
 * Accounts: mara, listener, ada (admin). Password for all: listen-loudly
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

import brand from "@app/brand";

import { Fail } from "./errors.ts";
import { serveMedia } from "./media.ts";
import { sendJson, serveApi } from "./router.ts";
import { db, PASSWORD, reset } from "./state.ts";

const port = Number(process.env.MOCK_PORT ?? 3000);

/** Test switches: ?slow=ms, ?fail=n (the next n writes fail), ?closed=1, ?bare (no pictures). */
function applySwitches(switches: URLSearchParams) {
  db.slow = Number(switches.get("slow") ?? db.slow);
  db.failNext = Number(switches.get("fail") ?? db.failNext);

  if (switches.has("closed")) {
    db.closed = switches.get("closed") === "1";
  }

  if (switches.has("bare")) {
    for (const t of db.tracks) {
      t.artworkUrl = null;
    }

    for (const u of db.users) {
      u.avatarUrl = u.bannerUrl = null;
    }
  }
}

async function serve(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url!, "http://mock");

  if (url.pathname === "/__reset") {
    reset();

    return void res.writeHead(204).end();
  }

  if (url.pathname === "/__set") {
    applySwitches(url.searchParams);

    return void res.writeHead(204).end();
  }

  if (url.pathname.startsWith("/media/")) {
    return serveMedia(url.pathname, req, res);
  }

  if (url.pathname === "/api/openapi.json") {
    return sendJson(res, 200, { openapi: "3.1.0" });
  }

  await serveApi(url, req, res);
}

createServer(async (req, res) => {
  try {
    await serve(req, res);
  } catch (err) {
    if (err instanceof Fail) {
      const { code, message, fields } = err;

      return sendJson(res, err.status, { error: { code, message, ...(fields && { fields }) } });
    }

    console.error(req.method, req.url, err);
    sendJson(res, 500, { error: { code: "internal", message: "The mock failed. See its log." } });
  }
}).listen(port, "127.0.0.1", () =>
  console.log(
    `Mock ${brand.name} API on http://127.0.0.1:${port} (mara, listener or ada, password ${PASSWORD})`,
  ),
);
