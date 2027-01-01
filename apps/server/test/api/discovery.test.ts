import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { failure, type Instance, type Person, publishTrack, startInstance } from "../harness.ts";

let server: Instance;
let alice: Person;
let bob: Person;
const nobody = () => server.anonymous();

beforeAll(async () => {
  server = await startInstance();
  alice = await server.join("alice");
  bob = await server.join("bob");
});
afterAll(() => server?.stop());

describe("discovery", () => {
  it("pages through every track exactly once", async () => {
    const seen: string[] = [];
    let cursor: string | undefined;

    do {
      const page = await nobody().listLatestTracks({ query: { limit: 3, cursor } });

      seen.push(...page.items.map((t) => t.id));
      cursor = page.nextCursor ?? undefined;
    } while (cursor);

    expect(new Set(seen).size).toBe(seen.length);
    const all = await nobody().listLatestTracks({ query: { limit: 50 } });

    expect(seen).toEqual(all.items.map((t) => t.id));
  });

  it("searches titles by word start, tags and people", async () => {
    const track = await publishTrack(bob, "Ղարաբաղ Electronica", {
      tags: ["ambient"],
      genre: "Ambient",
    });
    const titles = async (q: string) =>
      (await nobody().search({ query: { q } })).tracks.map((t) => t.id);

    expect(await titles("electr")).toContain(track.id);
    expect(await titles("Ղարա")).toContain(track.id);
    expect(await titles("#ambient")).toContain(track.id);
    expect(await titles("%")).not.toContain(track.id);
    expect(await titles("' | & ! :*")).toEqual([]);
    expect((await nobody().search({ query: { q: "@ali", type: "users" } })).users[0]?.handle).toBe(
      "alice",
    );
    expect(
      (await nobody().listLatestTracks({ query: { tag: "Ambient" } })).items.map((t) => t.id),
    ).toEqual([track.id]);
    expect(
      (await nobody().listLatestTracks({ query: { genre: "ambient" } })).items.map((t) => t.id),
    ).toEqual([track.id]);
    expect((await nobody().listTrendingTags()).items.map((t) => t.tag)).toContain("ambient");
  });

  it("ranks tracks with attention first", async () => {
    const hot = await publishTrack(alice, "Hot one");

    await bob.api.like({ params: { id: hot.id } });
    await bob.api.repost({ params: { id: hot.id } });
    expect((await nobody().listTrendingTracks()).items[0]?.id).toBe(hot.id);
    expect(
      (await nobody().listRelatedTracks({ params: { id: hot.id } })).items.map((t) => t.id),
    ).not.toContain(hot.id);
    expect((await nobody().listSuggestedUsers()).items.length).toBeGreaterThan(0);
  });
});

describe("playlists", () => {
  it("creates, reorders and hides tracks that became private", async () => {
    const [a, b, c] = [
      await publishTrack(alice, "P1"),
      await publishTrack(alice, "P2"),
      await publishTrack(bob, "P3"),
    ];
    const list = await alice.api.createPlaylist({
      body: { title: "My Mix", trackIds: [a.id, b.id] },
    });

    expect(list).toMatchObject({ slug: "my-mix", path: "/@alice/sets/my-mix", trackCount: 2 });
    const params = { id: list.id };

    await alice.api.addPlaylistTrack({ params: { ...params, trackId: c.id } });
    const ordered = await alice.api.setPlaylistTracks({
      params,
      body: { trackIds: [c.id, a.id, b.id] },
    });

    expect(ordered.tracks.map((t) => t.title)).toEqual(["P3", "P1", "P2"]);
    await bob.api.updateTrack({ params: { id: c.id }, body: { visibility: "private" } });
    const seen = await nobody().getUserPlaylist({ params: { ref: "alice", slug: "my-mix" } });

    expect(seen.tracks.map((t) => t.title)).toEqual(["P1", "P2"]);
    expect(seen.trackCount).toBe(2);
    expect(
      (await alice.api.removePlaylistTrack({ params: { ...params, trackId: a.id } })).trackCount,
    ).toBe(1);
    expect(await failure(bob.api.updatePlaylist({ params, body: { title: "x" } }))).toMatchObject({
      status: 403,
    });
    await alice.api.updatePlaylist({ params, body: { visibility: "private" } });
    expect(await failure(nobody().getPlaylist({ params }))).toMatchObject({ status: 404 });
    await alice.api.deletePlaylist({ params });
    expect(await failure(alice.api.getPlaylist({ params }))).toMatchObject({ status: 404 });
  });

  it("shows covers, likes and which of your playlists hold a track", async () => {
    const [a, b] = [await publishTrack(alice, "C1"), await publishTrack(alice, "C2")];
    const list = await alice.api.createPlaylist({
      body: { title: "Likeable", trackIds: [b.id, a.id] },
    });
    const params = { id: list.id };

    expect(list.covers.map((c) => c.id)).toEqual([b.id, a.id]);
    expect(list.covers[0]?.title).toBe(b.title);
    expect(list).toMatchObject({ likes: 0, viewer: { liked: false } });
    expect(await failure(nobody().likePlaylist({ params }))).toMatchObject({ status: 401 });
    await bob.api.likePlaylist({ params });
    expect(await bob.api.likePlaylist({ params })).toMatchObject({
      likes: 1,
      viewer: { liked: true },
    });
    expect(await nobody().getPlaylist({ params })).toMatchObject({ likes: 1, viewer: null });
    expect((await bob.api.listLikedPlaylists()).items.map((p) => p.id)).toEqual([list.id]);
    await alice.api.updatePlaylist({ params, body: { visibility: "private" } });
    expect((await bob.api.listLikedPlaylists()).items).toEqual([]);
    expect(await failure(bob.api.likePlaylist({ params }))).toMatchObject({ status: 404 });
    await alice.api.updatePlaylist({ params, body: { visibility: "public" } });
    expect(await bob.api.unlikePlaylist({ params })).toMatchObject({
      likes: 0,
      viewer: { liked: false },
    });
    const mine = await alice.api.listPlaylistsWithTrack({ params: { id: a.id } });

    expect(mine.playlistIds).toEqual([list.id]);
    expect((await bob.api.listPlaylistsWithTrack({ params: { id: a.id } })).playlistIds).toEqual(
      [],
    );
  });
});
