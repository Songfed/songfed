import { escapeHtml, formatTime } from "../../lib/text.ts";

export type Channel = {
  title: string;
  author: string;
  /** Plain text. */
  description: string;
  /** The page that the feed belongs to. */
  link: string;
  /** The address of the feed itself. */
  self: string;
  image: string | null;
  /** "episodic" is played newest first, "serial" in the order of the numbers. */
  type: "episodic" | "serial";
};

export type Item = {
  /** Stays the same when the track gets another title or address. */
  id: string;
  title: string;
  author: string;
  link: string;
  html: string;
  image: string | null;
  audio: { url: string; type: string; bytes: number };
  durationMs: number | null;
  publishedAt: Date;
  categories: string[];
};

// Characters that XML can't hold, not even escaped.
// eslint-disable-next-line no-control-regex
const NOT_XML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g;
const xml = (value: string) => escapeHtml(value.toWellFormed().replace(NOT_XML, ""));

const element = (name: string, value: string | number | null) =>
  value === null || value === "" ? "" : `<${name}>${xml(String(value))}</${name}>`;

const artwork = (url: string | null) => (url ? `<itunes:image href="${xml(url)}"/>` : "");

function toItem(item: Item, type: Channel["type"], index: number) {
  return [
    "<item>",
    element("title", item.title),
    element("link", item.link),
    `<guid isPermaLink="false">${xml(item.id)}</guid>`,
    element("pubDate", item.publishedAt.toUTCString()),
    element("description", item.html),
    `<enclosure url="${xml(item.audio.url)}" length="${item.audio.bytes}" type="${xml(item.audio.type)}"/>`,
    ...item.categories.map((category) => element("category", category)),
    element("dc:creator", item.author),
    element("itunes:author", item.author),
    element("itunes:duration", item.durationMs === null ? null : formatTime(item.durationMs)),
    artwork(item.image),
    type === "serial" ? element("itunes:episode", index + 1) : "",
    "</item>",
  ];
}

/** RSS 2.0, with the additions that podcast apps read. */
export function toRss(channel: Channel, items: Item[]): string {
  const { title, link, image } = channel;
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd">',
    "<channel>",
    element("title", title),
    element("link", link),
    `<atom:link href="${xml(channel.self)}" rel="self" type="application/rss+xml"/>`,
    // Required, so a feed without a text repeats its title.
    element("description", channel.description || title),
    element("itunes:author", channel.author),
    element("itunes:type", channel.type),
    '<itunes:category text="Music"/>',
    image
      ? `<image>${element("url", image)}${element("title", title)}${element("link", link)}</image>`
      : "",
    artwork(image),
    ...items.flatMap((item, index) => toItem(item, channel.type, index)),
    "</channel>",
    "</rss>",
  ];

  return `${lines.filter(Boolean).join("\n")}\n`;
}
