import { type Context, Hono } from "hono";
import { etag } from "hono/etag";

import type { App } from "../app.ts";
import { notFound } from "../lib/errors.ts";
import { getPlaylistFeed, getUserFeed } from "../services/feeds/index.ts";

/**
 * RSS feeds, next to the pages they belong to. No track or playlist can have
 * such an address, because a slug never holds a dot.
 */
export function createFeeds(app: App) {
  const feeds = new Hono();

  // Readers ask again and again, and mostly nothing is new.
  feeds.use("/:handle{@[^/]+}/feed.xml", etag());
  feeds.use("/:handle{@[^/]+}/sets/:slug/feed.xml", etag());

  const send = (c: Context, rss: string) =>
    c.body(rss, 200, {
      "content-type": "application/rss+xml; charset=utf-8",
      "cache-control": "public, max-age=300",
      // Feed readers that run in a browser.
      "access-control-allow-origin": "*",
    });
  /** PostgreSQL can't take a NUL, and no name has one. */
  const read = (value: string) => {
    if (value.includes("\0")) {
      throw notFound("feed");
    }

    return value;
  };

  feeds.get("/:handle{@[^/]+}/feed.xml", async (c) =>
    send(c, await getUserFeed(app, read(c.req.param("handle")))),
  );
  feeds.get("/:handle{@[^/]+}/sets/:slug/feed.xml", async (c) =>
    send(c, await getPlaylistFeed(app, read(c.req.param("handle")), read(c.req.param("slug")))),
  );

  return feeds;
}
