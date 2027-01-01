import type { MetaDescriptor } from "react-router";

import type { PlaylistDetail, Track } from "./api/client";
import { t } from "./i18n";
import type { Theme } from "./session";

/** What another website shows. Ids, unlike addresses, stay the same when an artist renames something. */
export interface Embeddable {
  kind: "tracks" | "playlists";
  id: string;
  /** "Night Drive by Alice" */
  name: string;
  height: number;
}

const CARD = 166;
/** Between the card and the list. */
const LINE = 1;
const ROW = 36;
/** A list longer than this scrolls; a shorter one leaves room to grow. */
const MIN_ROWS = 3;
const MAX_ROWS = 8;

const nameOf = (x: Track | PlaylistDetail) =>
  t("common.byArtist", { title: x.title, artist: x.user.displayName });

export const embedTrack = (track: Track): Embeddable => ({
  kind: "tracks",
  id: track.id,
  name: nameOf(track),
  height: CARD,
});

export const embedPlaylist = (playlist: PlaylistDetail): Embeddable => ({
  kind: "playlists",
  id: playlist.id,
  name: nameOf(playlist),
  height: CARD + LINE + ROW * Math.min(MAX_ROWS, Math.max(MIN_ROWS, playlist.tracks.length)),
});

export const embedPath = ({ kind, id }: Embeddable, theme: Theme = "system") =>
  `/embed/${kind}/${id}${theme === "system" ? "" : `?theme=${theme}`}`;

/** Only these pages may be shown inside other websites. Everything else refuses it. */
export const isEmbed = (pathname: string) =>
  /^\/embed\/(?:tracks|playlists)\/[^/]+\/?$/.test(pathname);

const escapes: Record<string, string> = { "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" };
const escape = (text: string) => text.replace(/[&"<>]/g, (c) => escapes[c]!);

/** The HTML that people paste into their own page. */
export function embedCode(origin: string, what: Embeddable, theme?: Theme) {
  const attributes = {
    title: what.name,
    src: origin + embedPath(what, theme),
    width: "100%",
    height: String(what.height),
    // Old, but blogs that remove `style` keep it.
    frameborder: "0",
    allow: "autoplay",
    loading: "lazy",
  };
  const written = Object.entries(attributes).map(([name, value]) => `${name}="${escape(value)}"`);

  return `<iframe ${written.join(" ")}></iframe>`;
}

/** Lets websites find the player when someone pastes the address of the page there. */
export function embedMeta(origin: string, path: string, what: Embeddable): MetaDescriptor[] {
  return [
    {
      tagName: "link",
      rel: "alternate",
      type: "application/json+oembed",
      title: what.name,
      href: `${origin}/oembed?${new URLSearchParams({ url: origin + path })}`,
    },
    // Mastodon makes a playable card from these.
    { name: "twitter:player", content: origin + embedPath(what) },
    { name: "twitter:player:width", content: "640" },
    { name: "twitter:player:height", content: String(what.height) },
  ];
}
