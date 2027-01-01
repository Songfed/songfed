import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { type Instance, type Person, publishTrack, startInstance } from "../harness.ts";

let server: Instance;
let alice: Person;

beforeAll(async () => {
  server = await startInstance();
  alice = await server.join("alice");
});
afterAll(() => server?.stop());

const get = (path: string, init?: RequestInit) => fetch(server.origin + path, init);
const read = async (path: string) => {
  const response = await get(path);

  expect(response.status, path).toBe(200);

  return response.text();
};
const titles = (rss: string) =>
  [...rss.matchAll(/<item>\n<title>(.*?)<\/title>/g)].map(([, title]) => title);

describe("RSS feeds", () => {
  it("lists an artist's public tracks with their audio, newest first", async () => {
    await alice.api.updateMe({ body: { displayName: "Alice & Co", bio: "Songs <3" } });
    const first = await publishTrack(alice, 'Tea & "Toast" \u0001<live>', {
      description: "One\nhttps://example.com/?a=1&b=2",
      genre: "Ambient",
      tags: ["rain"],
    });

    await publishTrack(alice, "Second");
    await publishTrack(alice, "Hidden", { visibility: "private" });
    await publishTrack(alice, "By link", { visibility: "unlisted" });

    const response = await get("/@alice/feed.xml");

    expect(response.headers.get("content-type")).toBe("application/rss+xml; charset=utf-8");
    const rss = await response.text();

    expect(titles(rss)).toEqual(["Second", "Tea &#38; &#34;Toast&#34; &#60;live&#62;"]);
    expect(rss).toContain("<title>Alice &#38; Co</title>");
    expect(rss).toContain("<description>Songs &#60;3</description>");
    expect(rss).toContain(
      `<atom:link href="${server.origin}/@alice/feed.xml" rel="self" type="application/rss+xml"/>`,
    );
    expect(rss).toContain(
      `<guid isPermaLink="false">${server.origin}/ap/tracks/${first.id}</guid>`,
    );
    expect(rss).toContain("<category>Ambient</category>\n<category>rain</category>");
    expect(rss).toContain("<itunes:duration>0:03</itunes:duration>");
    expect(rss).toContain(`<pubDate>${new Date(first.publishedAt ?? 0).toUTCString()}</pubDate>`);

    const [, url = "", length] =
      new RegExp(
        `<enclosure url="([^"]*${first.id}[^"]*)" length="(\\d+)" type="audio/mpeg"/>`,
      ).exec(rss) ?? [];
    const audio = await fetch(url);

    expect((await audio.arrayBuffer()).byteLength).toBe(Number(length));
  });

  it("answers 304 until something changes", async () => {
    const etag = (await get("/@alice/feed.xml")).headers.get("etag") ?? "";
    const again = () => get("/@alice/feed.xml", { headers: { "if-none-match": etag } });

    expect((await again()).status).toBe(304);
    await publishTrack(alice, "Third");
    expect((await again()).status).toBe(200);
    expect((await get("/@alice/feed.xml", { method: "HEAD" })).status).toBe(200);
  });

  it("keeps a public playlist in its order, without tracks that aren't public", async () => {
    const tracks = [
      await publishTrack(alice, "B side"),
      await publishTrack(alice, "Secret", { visibility: "unlisted" }),
      await publishTrack(alice, "A side"),
    ];
    const body = { title: "Both sides", trackIds: tracks.map((track) => track.id) };
    const playlist = await alice.api.createPlaylist({ body: { ...body, visibility: "public" } });
    const rss = await read(`${playlist.path}/feed.xml`);

    expect(titles(rss)).toEqual(["B side", "A side"]);
    expect(rss).toContain("<itunes:type>serial</itunes:type>");
    expect(rss).toContain("<itunes:episode>2</itunes:episode>");

    for (const visibility of ["unlisted", "private"] as const) {
      const other = await alice.api.createPlaylist({
        body: { title: visibility, visibility, trackIds: [] },
      });
      const url = `${other.path}/feed.xml`;

      // Also for the owner: the answer may be stored for everyone.
      expect((await get(url, { headers: { cookie: alice.cookie() } })).status).toBe(404);
    }
  });

  it("answers 404 for people and playlists it doesn't have", async () => {
    for (const path of [
      "/@nobody/feed.xml",
      "/@nobody@other.example/feed.xml",
      "/@alice/sets/nothing/feed.xml",
      "/@%00/feed.xml",
      "/@alice/sets/%00/feed.xml",
      "/@%E0%A4%A/feed.xml",
    ]) {
      expect((await get(path)).status, path).toBe(404);
    }
  });
});
