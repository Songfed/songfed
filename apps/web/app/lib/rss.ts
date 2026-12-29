import type { MetaDescriptor } from "react-router";

/** The RSS feed of an artist or a playlist, next to its page. The backend makes it. */
export const feedPath = (page: { path: string }) => `${page.path}/feed.xml`;

/** Lets feed readers find the feed when they are given the address of the page. */
export const feedLink = (href: string, title: string): MetaDescriptor => ({
  tagName: "link",
  rel: "alternate",
  type: "application/rss+xml",
  title,
  href,
});
