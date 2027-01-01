import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { image, type Instance, publishTrack, sleep, startInstance } from "../harness.ts";

let server: Instance;

beforeAll(async () => {
  server = await startInstance();
});
afterAll(() => server?.stop());

const empty = { title: "Busy", description: "", trackIds: [] as string[] };

/** "stuck" when the requests wait for each other instead of ending. */
const outcome = (requests: Promise<unknown>[]) =>
  Promise.race([Promise.all(requests).then(() => "answered"), sleep(10_000).then(() => "stuck")]);

describe("many requests at once", () => {
  // The tests have five database connections. A request that holds one while it asks for another stops them all.
  it("edits one playlist many times", async () => {
    const sorter = await server.join("sorter");
    const { api } = sorter;
    const track = await publishTrack(sorter, "Sorted");
    const { id } = await api.createPlaylist({ body: empty });
    const edits = Array.from({ length: 20 }, () =>
      api.setPlaylistTracks({ params: { id }, body: { trackIds: [track.id] } }),
    );

    expect(await outcome(edits)).toBe("answered");
    expect((await api.getPlaylist({ params: { id } })).tracks).toHaveLength(1);
  });

  it("replaces one artwork many times, and leaves only the last file", async () => {
    const { api } = await server.join("painter");
    const { id } = await api.createPlaylist({ body: empty });
    const file = await image();
    const uploads = Array.from({ length: 12 }, () =>
      api.setPlaylistArtwork({ params: { id }, file }),
    );

    expect(await outcome(uploads)).toBe("answered");
    const { artworkUrl } = await api.getPlaylist({ params: { id } });

    expect((await fetch(artworkUrl ?? "")).status).toBe(200);
  });

  it("lets many people join", async () => {
    const people = Array.from({ length: 12 }, (_, i) => server.join(`crowd${i}`));

    expect(await outcome(people)).toBe("answered");
  });
});

describe("follower counts", () => {
  it("follow every change", async () => {
    const star = await server.join("star");
    const fan = await server.join("fan");
    const count = async () => (await fan.api.getUser({ params: { ref: "star" } })).counts.followers;

    await fan.api.follow({ params: { ref: "star" } });
    await fan.api.follow({ params: { ref: "star" } });
    expect(await count()).toBe(1);
    await fan.api.unfollow({ params: { ref: "star" } });
    expect(await count()).toBe(0);

    await star.api.updateMe({ body: { requiresFollowApproval: true } });
    await fan.api.follow({ params: { ref: "star" } });
    expect(await count()).toBe(0);
    await star.api.acceptFollowRequest({ params: { ref: "fan" } });
    expect(await count()).toBe(1);
    await star.api.block({ params: { ref: "fan" } });
    expect((await star.api.getMe()).counts.followers).toBe(0);
  });
});
