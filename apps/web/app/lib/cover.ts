import type { Playlist, Track } from "./api/client";

/** Twelve hues, far enough apart to tell from each other. */
const HUES = [20, 52, 84, 118, 148, 176, 208, 238, 268, 298, 326, 352];

function hash(s: string) {
  let h = 2166136261;

  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  }

  // One more round of mixing, because names often differ only at the end.
  h = Math.imul(h ^ (h >>> 15), 2246822507);

  return (h ^ (h >>> 13)) >>> 0;
}

/** The hue that belongs to a title or a handle. Titles, unlike ids, are the same on every server. */
export const hue = (seed: string) => HUES[hash(seed) % HUES.length]!;
export const hueVars = (seed: string) => ({ "--h": hue(seed) }) as React.CSSProperties;

export interface Art {
  src: string | null;
  seed: string;
  parts?: Playlist["covers"];
}

export const trackArt = (t: Pick<Track, "title" | "artworkUrl">): Art => ({
  src: t.artworkUrl,
  seed: t.title,
});

/** Four covers make a square; with fewer, the first track stands for the list. */
export const playlistArt = (p: Playlist): Art => {
  const parts = p.covers ?? [];

  return parts.length === 4
    ? { src: null, seed: p.title, parts }
    : { src: p.artworkUrl, seed: parts[0]?.title ?? p.title };
};
