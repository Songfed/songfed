import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  failure,
  image,
  type Instance,
  makeAudio,
  type Person,
  publishTrack,
  startInstance,
  until,
} from "../harness.ts";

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

describe("tracks", () => {
  it.each(["mp3", "wav", "flac", "ogg", "opus", "m4a", "aiff"])(
    "accepts %s and makes a stream and waveform",
    async (format) => {
      const file = await makeAudio(format, { title: format === "wav" ? "" : `Tone ${format}` });
      const created = await alice.api.uploadTrack({
        query: { filename: `my_tone.${format}` },
        file,
      });

      expect(created).toMatchObject({
        state: "processing",
        visibility: "private",
        streamUrl: null,
        publishedAt: null,
      });
      expect(created.title).toBe(format === "wav" ? "my tone" : `Tone ${format}`);
      const track = await until("processing", async () => {
        const now = await alice.api.getTrack({ params: { id: created.id } });

        return now.state !== "processing" && now;
      });

      expect(track.state).toBe("ready");
      expect(track.durationMs).toBeGreaterThan(2900);
      expect(track.durationMs).toBeLessThan(3200);
      expect(track.waveform).toHaveLength(500);
      // The tone gets louder, so the end must be higher than the start.
      expect(track.waveform?.[450]).toBeGreaterThan((track.waveform?.[50] ?? 100) + 40);
      await alice.api.deleteTrack({ params: { id: created.id } });
    },
  );

  it("refuses files without audio, and playlists that point elsewhere", async () => {
    const upload = (content: string, filename: string) =>
      failure(alice.api.uploadTrack({ query: { filename }, file: new Blob([content]) }));

    expect(await upload("just text", "song.mp3")).toMatchObject({ status: 415 });
    expect(await upload("", "song.mp3")).toMatchObject({ status: 400 });
    expect(
      await upload(
        "#EXTM3U\n#EXT-X-TARGETDURATION:1\n#EXTINF:1,\nfile:///etc/passwd\n#EXT-X-ENDLIST\n",
        "song.mp3",
      ),
    ).toMatchObject({ status: 415 });
    expect(await upload("ffconcat version 1.0\nfile /etc/passwd\n", "song.mp3")).toMatchObject({
      status: 415,
    });
    expect(
      await failure(nobody().uploadTrack({ query: { filename: "a.mp3" }, file: new Blob(["x"]) })),
    ).toMatchObject({ status: 401 });
  });

  it("streams with ranges", async () => {
    const track = await publishTrack(alice, "Ranges");
    const url = track.streamUrl ?? "";
    const whole = await fetch(url);
    const bytes = Buffer.from(await whole.arrayBuffer());

    expect(whole.status).toBe(200);
    expect(whole.headers.get("accept-ranges")).toBe("bytes");
    const part = await fetch(url, { headers: { range: "bytes=100-199" } });

    expect(part.status).toBe(206);
    expect(part.headers.get("content-range")).toBe(`bytes 100-199/${bytes.length}`);
    expect(Buffer.from(await part.arrayBuffer()).equals(bytes.subarray(100, 200))).toBe(true);
    const tail = await fetch(url, { headers: { range: "bytes=-50" } });

    expect(Buffer.from(await tail.arrayBuffer()).equals(bytes.subarray(-50))).toBe(true);
    expect((await fetch(url, { headers: { range: `bytes=${bytes.length}-` } })).status).toBe(416);
    const head = await fetch(url, { method: "HEAD" });

    expect(head.headers.get("content-length")).toBe(String(bytes.length));
  });

  it("hides private tracks everywhere, including the file", async () => {
    const track = await publishTrack(alice, "Secret demo", { visibility: "private" });

    for (const attempt of [
      () => nobody().getTrack({ params: { id: track.id } }),
      () => bob.api.getTrack({ params: { id: track.id } }),
      () => bob.api.getUserTrack({ params: { ref: "alice", slug: track.slug } }),
      () => bob.api.like({ params: { id: track.id } }),
      () => bob.api.listComments({ params: { id: track.id } }),
      () => bob.api.deleteTrack({ params: { id: track.id } }),
      () => bob.api.updateTrack({ params: { id: track.id }, body: { title: "x" } }),
    ]) {
      expect(await failure(attempt())).toMatchObject({ status: 404 });
    }

    expect((await fetch(track.streamUrl ?? "")).status).toBe(404);
    expect(
      (
        await fetch(`${server.origin}/ap/tracks/${track.id}`, {
          headers: { accept: "application/activity+json" },
        })
      ).status,
    ).toBe(404);
    expect(
      (await fetch(track.streamUrl ?? "", { headers: { cookie: alice.cookie() } })).status,
    ).toBe(200);
    const listed = async () =>
      (await nobody().search({ query: { q: "Secret demo" } })).tracks.length +
      (await nobody().listUserTracks({ params: { ref: "alice" } })).items.filter(
        (t) => t.id === track.id,
      ).length;

    expect(await listed()).toBe(0);
    // Unlisted: reachable by link, absent from lists.
    await alice.api.updateTrack({ params: { id: track.id }, body: { visibility: "unlisted" } });
    expect((await nobody().getTrack({ params: { id: track.id } })).title).toBe("Secret demo");
    expect(await listed()).toBe(0);
  });

  it("lets only the owner edit, and keeps addresses unique", async () => {
    const one = await publishTrack(alice, "Night Drive");
    const two = await publishTrack(alice, "Night Drive");

    expect([one.slug, two.slug]).toEqual(["night-drive", "night-drive-2"]);
    expect((await publishTrack(alice, "Likes")).slug).toBe("likes-2"); // /@alice/likes is a tab
    const renamed = await alice.api.updateTrack({
      params: { id: one.id },
      body: { title: "Night Drives" },
    });

    expect(renamed.slug).toBe("night-drive"); // published links keep working
    expect(
      await failure(bob.api.updateTrack({ params: { id: one.id }, body: { title: "Mine" } })),
    ).toMatchObject({ status: 403 });
    expect(await failure(bob.api.deleteTrack({ params: { id: one.id } }))).toMatchObject({
      status: 403,
    });
    expect(
      await failure(alice.api.updateTrack({ params: { id: two.id }, body: { slug: one.slug } })),
    ).toMatchObject({ status: 409, fields: { slug: expect.any(String) } });
    expect(
      await failure(alice.api.updateTrack({ params: { id: two.id }, body: { slug: "sets" } })),
    ).toMatchObject({ status: 400 });
    const edited = await alice.api.updateTrack({
      params: { id: two.id },
      body: { slug: "night-drive-remix", tags: ["#House", "house", "Deep_House"], genre: "House" },
    });

    expect(edited).toMatchObject({
      slug: "night-drive-remix",
      tags: ["house", "deep_house"],
      path: "/@alice/night-drive-remix",
    });
    expect(
      (await nobody().getUserTrack({ params: { ref: "@alice", slug: "night-drive-remix" } })).id,
    ).toBe(two.id);
  });

  it("offers the original only when the owner allows it", async () => {
    const track = await publishTrack(alice, 'Tone "raw"/1');

    expect((await bob.api.getTrack({ params: { id: track.id } })).downloadUrl).toBeNull();
    const url = `${server.origin}/media/tracks/${track.id}/original`;

    expect((await fetch(url)).status).toBe(404);
    await alice.api.updateTrack({ params: { id: track.id }, body: { downloadable: true } });
    const response = await fetch(
      (await bob.api.getTrack({ params: { id: track.id } })).downloadUrl ?? "",
    );

    expect(response.headers.get("content-disposition")).toContain(
      'attachment; filename="Tone _raw__1.mp3"',
    );
  });

  it("sets and removes artwork, and deletes files with the track", async () => {
    const track = await publishTrack(alice, "Covered");
    const { artworkUrl } = await alice.api.setTrackArtwork({
      params: { id: track.id },
      file: await image("#0044ff"),
    });

    expect((await fetch(artworkUrl ?? "")).status).toBe(200);
    await alice.api.deleteTrack({ params: { id: track.id } });
    expect(await failure(alice.api.getTrack({ params: { id: track.id } }))).toMatchObject({
      status: 404,
    });
    await until(
      "the artwork file to go",
      async () => (await fetch(artworkUrl ?? "")).status === 404,
    );
    expect(
      (
        await fetch(`${server.origin}/ap/tracks/${track.id}`, {
          headers: { accept: "application/activity+json" },
        })
      ).status,
    ).toBe(410);
  });

  it("counts a listener once and keeps their history", async () => {
    const track = await publishTrack(alice, "Counted");

    for (let i = 0; i < 3; i++) {
      await bob.api.recordPlay({ params: { id: track.id } });
    }

    await nobody().recordPlay({ params: { id: track.id } });
    expect((await nobody().getTrack({ params: { id: track.id } })).counts.plays).toBe(2);
    expect(
      (await bob.api.getHistory()).items.filter((item) => item.track.id === track.id),
    ).toHaveLength(1);
    await bob.api.clearHistory();
    expect((await bob.api.getHistory()).items).toHaveLength(0);
  });
});
