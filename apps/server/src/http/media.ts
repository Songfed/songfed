import { extname } from "node:path";
import { Readable } from "node:stream";

import { type Context, Hono } from "hono";

import type { App } from "../app.ts";
import { notFound } from "../lib/errors.ts";
import { isUuid } from "../lib/text.ts";
import { findTrack } from "../services/tracks/find.ts";
import type { Range } from "../storage.ts";
import { getViewer } from "./session.ts";

/** Reads one byte range. "invalid" means 416; null means the whole file. */
export function parseRange(header: string | undefined, size: number): Range | "invalid" | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? "");

  // Several ranges, or another unit: the whole file is a valid answer.
  if (!match) {
    return null;
  }

  const [, from = "", to = ""] = match;

  if (from === "" && to === "") {
    return null;
  }

  const start = from === "" ? Math.max(0, size - Number(to)) : Number(from);
  const end = from === "" || to === "" ? size - 1 : Math.min(Number(to), size - 1);

  return start > end || start >= size ? "invalid" : { start, end };
}

export function createMedia(app: App) {
  const media = new Hono();

  const sendFile = async (
    c: Context,
    key: string,
    type: string,
    headers: Record<string, string>,
  ) => {
    const size = await app.storage.size(key);

    if (size === null) {
      throw notFound("file");
    }

    c.header("accept-ranges", "bytes");
    c.header("content-type", type);
    c.header("content-security-policy", "default-src 'none'; sandbox");
    // Other servers' pages may play and show these files.
    c.header("cross-origin-resource-policy", "cross-origin");
    c.header("access-control-allow-origin", "*");

    for (const [name, value] of Object.entries(headers)) {
      c.header(name, value);
    }

    const range = parseRange(c.req.header("range"), size);
    const status = range ? 206 : 200;

    if (range === "invalid") {
      c.header("content-range", `bytes */${size}`);

      return c.body(null, 416);
    }

    const { start, end } = range ?? { start: 0, end: size - 1 };

    c.header("content-length", String(end - start + 1));

    if (range) {
      c.header("content-range", `bytes ${start}-${end}/${size}`);
    }

    if (c.req.method === "HEAD") {
      return c.body(null, status);
    }

    const stream = await app.storage.read(key, range ?? undefined);

    return c.body(Readable.toWeb(stream) as ReadableStream, status);
  };

  media.get("/images/:name{[A-Za-z0-9_-]+\\.(?:jpg|png)}", (c) => {
    const name = c.req.param("name");

    const type = name.endsWith(".png") ? "image/png" : "image/jpeg";

    return sendFile(c, `images/${name}`, type, {
      "cache-control": "public, max-age=31536000, immutable",
    });
  });

  media.get("/tracks/:id/:file{audio\\.mp3|original}", async (c) => {
    const id = c.req.param("id");

    if (!isUuid(id)) {
      throw notFound("track");
    }

    const { viewer } = await getViewer(app, c);
    const { track } = await findTrack(app, id, viewer?.id ?? null);
    const caching = {
      "cache-control": track.visibility === "public" ? "public, max-age=3600" : "private, no-store",
    };

    if (c.req.param("file") === "audio.mp3") {
      if (!track.streamKey) {
        throw notFound("audio");
      }

      return sendFile(c, track.streamKey, "audio/mpeg", caching);
    }

    if (!track.originalKey || !(track.downloadable || track.userId === viewer?.id)) {
      throw notFound("file");
    }

    const name = `${track.title}${extname(track.originalKey)}`.replace(/[/\\\r\n"]/g, "_");

    return sendFile(c, track.originalKey, "application/octet-stream", {
      ...caching,
      "content-disposition": `attachment; filename="${name.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name)}`,
    });
  });
  media.all("*", () => {
    throw notFound("file");
  });

  return media;
}
