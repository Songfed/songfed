import type { IncomingMessage, ServerResponse } from "node:http";

import { cover } from "./art.ts";
import { banners, faces } from "./data/people.ts";
import { art, sound } from "./data/tracks.ts";
import { piece } from "./pieces.ts";
import { portrait } from "./portrait.ts";
import { db } from "./state.ts";

/** Pictures, uploads and audio, with byte ranges like the real server. */
export function serveMedia(path: string, req: IncomingMessage, res: ServerResponse) {
  const [, , kind, name = ""] = path.split("/");
  const n = parseInt(name, 10);
  let type = "image/svg+xml";
  let body: Buffer | undefined;

  if (kind === "art" && art[n]) {
    body = Buffer.from(cover(art[n]![0], art[n]![1], n + 1));
  }

  if (kind === "banner" && banners[n]) {
    body = Buffer.from(
      cover(banners[n]![0], banners[n]![1], n + 40).replace(
        'viewBox="0 0 600 600" width="600" height="600"',
        'viewBox="0 170 600 126" width="1240" height="260"',
      ),
    );
  }

  if (kind === "avatar" && faces[n]) {
    body = Buffer.from(portrait(n, faces[n]![0], faces[n]![1]));
  }

  if (kind === "file") {
    const f = db.files.get(name);

    if (f) {
      type = f.type;
      body = f.body;
    }
  }

  if (kind === "audio" && sound[n]) {
    type = "audio/wav";
    body = piece(n).wav;
  }

  if (!body) {
    return void res.writeHead(404).end();
  }

  const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? "");

  res
    .setHeader("content-type", type)
    .setHeader("accept-ranges", "bytes")
    .setHeader("cache-control", "public, max-age=600");

  if (!range) {
    return void res
      .writeHead(200, { "content-length": body.length })
      .end(req.method === "HEAD" ? undefined : body);
  }

  const from = Number(range[1]);
  const to = Math.min(body.length - 1, range[2] ? Number(range[2]) : body.length - 1);

  if (from > to) {
    return void res.writeHead(416, { "content-range": `bytes */${body.length}` }).end();
  }

  res
    .writeHead(206, {
      "content-range": `bytes ${from}-${to}/${body.length}`,
      "content-length": to - from + 1,
    })
    .end(body.subarray(from, to + 1));
}
