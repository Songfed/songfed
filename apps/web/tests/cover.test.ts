import { describe, expect, it } from "vitest";

import type { FeedItem, Playlist } from "~/lib/api/client";
import { hue, playlistArt } from "~/lib/cover";

import { byTrack } from "../app/components/lists/feed-list.tsx";

describe("covers", () => {
  it("keep their colour and use every hue", () => {
    expect(hue("Low Tide")).toBe(hue("Low Tide"));
    expect(new Set(Array.from({ length: 200 }, (_, i) => hue(`Track ${i}`))).size).toBe(12);
  });
  it("give a playlist the colour of its first track", () => {
    const list = (...titles: string[]) =>
      ({
        title: "Finds",
        artworkUrl: null,
        covers: titles.map((title) => ({ id: title, title, artworkUrl: null })),
      }) as unknown as Playlist;

    expect(playlistArt(list("Low Tide")).seed).toBe("Low Tide");
    expect(playlistArt(list()).seed).toBe("Finds");
    expect(playlistArt(list("a", "b", "c", "d")).parts).toHaveLength(4);
  });
});

const item = (id: string, track: string, type: "track" | "repost", actor: string) =>
  ({ id, type, at: "", actor: { id: actor }, track: { id: track } }) as unknown as FeedItem;

describe("feed", () => {
  it("shows a track once, with its reposters", () => {
    const posts = byTrack([
      item("1", "a", "repost", "x"),
      item("2", "b", "track", "z"),
      item("3", "a", "repost", "y"),
      item("4", "a", "repost", "x"),
      item("5", "a", "track", "z"),
    ]);

    expect(posts.map((p) => [p.item.id, p.reposters.map((u) => u.id)])).toEqual([
      ["1", ["x", "y"]],
      ["2", []],
    ]);
  });
});
