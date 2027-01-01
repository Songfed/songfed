import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { tracks as tracksTable, users } from "../src/db/schema/index.ts";
import { pickFile } from "../src/federation/remote/videos.ts";
import { failure, type Instance, type Person, sleep, startInstance, until } from "./harness.ts";
import { type Json, PUBLIC, startMastodon } from "./mastodon.ts";

// A stand-in for PeerTube: an account that sends videos, and its channel that announces them.
let server: Instance;
let alice: Person;
let peertube: Awaited<ReturnType<typeof startMastodon>>;
let channel: string;
let shared: string;

const codec = (value: string) => ({ type: "PropertyValue", name: "ffprobe_codec_type", value });
const file = (height: number, size: number, ...codecs: string[]) => ({
  type: "Link",
  mediaType: "video/mp4",
  href: `https://video.example/${height}.mp4`,
  height,
  size,
  attachment: codecs.map(codec),
});
const playlist = (...tag: Json[]) => [
  { type: "Link", mediaType: "text/html", href: "https://video.example/w/abc" },
  {
    type: "Link",
    mediaType: "application/x-mpegURL",
    href: "https://video.example/master.m3u8",
    tag,
  },
];

/** Puts a video on the server, as the real one describes it. */
function video(name: string, fields: Json = {}): Json {
  const id = `${peertube.origin}/videos/watch/${name}`;
  const json = {
    "@context": "https://www.w3.org/ns/activitystreams",
    id,
    type: "Video",
    name,
    duration: "PT84S",
    published: "2025-06-21T22:02:04.538Z",
    to: [PUBLIC],
    cc: [`${peertube.actorId}/followers`],
    attributedTo: [
      { type: "Person", id: peertube.actorId },
      { type: "Group", id: channel },
    ],
    mediaType: "text/markdown",
    content: "First line\nhttps://songs.example",
    licence: { identifier: "2", name: "Attribution - Share Alike" },
    icon: [280, 850].map((width) => ({
      type: "Image",
      mediaType: "image/jpeg",
      width,
      url: `https://video.example/${width}.jpg`,
    })),
    url: playlist(file(720, 900, "video"), file(0, 100, "audio")),
    ...fields,
  };

  peertube.objects.set(new URL(id).pathname, json);

  return json;
}
const announceOf = (object: Json, n = 1): Json => ({
  id: `${object.id}/announces/${n}`,
  type: "Announce",
  actor: channel,
  object: object.id,
  to: [PUBLIC],
});
const announce = (object: Json) =>
  peertube.post(shared, announceOf(object), { keyId: `${channel}#main-key` });

/** Follows someone on the PeerTube server, which accepts. */
async function follow(person: Person, ref: string, id: string) {
  await person.api.follow({ params: { ref } });
  const sent = await until("the Follow", async () =>
    peertube.received.find((a) => a.type === "Follow" && a.object === id),
  );
  const accept = { id: `${id}/accepts/1`, type: "Accept", actor: id, object: sent };

  await peertube.post(shared, accept, { keyId: `${id}#main-key` });
  await until("the Accept", async () => {
    const { viewer } = await person.api.getUser({ params: { ref } });

    return viewer?.follow === "following";
  });
}
const tracks = async (ref = `sets@${peertube.host}`) =>
  (await alice.api.listUserTracks({ params: { ref } })).items;
const titled = async (title: string) => (await tracks()).find((track) => track.title === title);

beforeAll(async () => {
  server = await startInstance({ REMOTE_WAVEFORMS: "false" });
  alice = await server.join("alice");
  peertube = await startMastodon("norayr");
  shared = `${server.origin}/ap/inbox`;
  channel = `${peertube.origin}/video-channels/sets`;
  peertube.objects.set("/video-channels/sets", {
    ...peertube.actor,
    id: channel,
    type: "Group",
    preferredUsername: "sets",
    inbox: `${channel}/inbox`,
    outbox: `${channel}/outbox`,
    publicKey: { ...(peertube.actor.publicKey as Json), id: `${channel}#main-key`, owner: channel },
  });
  peertube.objects.set("/video-channels/sets/outbox", {
    "@context": "https://www.w3.org/ns/activitystreams",
    id: `${channel}/outbox`,
    type: "OrderedCollection",
    totalItems: 1,
    orderedItems: [announceOf(video("older"))],
  });
});
afterAll(async () => {
  await peertube?.stop();
  await server?.stop();
});

describe("with a PeerTube-style server", () => {
  it("ignores videos of a channel that nobody follows", async () => {
    await announce(video("unasked"));
    await sleep(800);
    expect(peertube.rejected).toEqual([]);
    expect((await alice.api.search({ query: { q: "unasked" } })).tracks).toEqual([]);
  });

  it("finds a channel, with its older videos as tracks", async () => {
    const found = await alice.api.resolve({ query: { q: channel } });

    expect(found).toMatchObject({ type: "user", user: { handle: `sets@${peertube.host}` } });
    expect(await until("the older video", () => titled("older"))).toMatchObject({
      streamUrl: "https://video.example/0.mp4",
      artworkUrl: "https://video.example/850.jpg",
      originalUrl: "https://video.example/w/abc",
      durationMs: 84_000,
      license: "cc-by-sa",
      description: "First line\nhttps://songs.example",
      descriptionHtml: expect.stringContaining('First line<br><a href="https://songs.example"'),
    });
  });

  it("asks again soon for the older videos of a channel that had none", async () => {
    const { db } = server.running.app;
    const [track] = await tracks();
    const channelRow = eq(users.apId, channel);

    await db.delete(tracksTable).where(eq(tracksTable.id, track?.id ?? ""));
    await db
      .update(users)
      .set({ backfilledAt: new Date(Date.now() - 10 * 60_000) })
      .where(channelRow);
    await alice.api.resolve({ query: { q: channel } });
    await until("the older video", () => titled("older"));
  });

  it("asks again when someone opens the profile, also after a video that fails", async () => {
    const { db } = server.running.app;

    await db
      .update(users)
      .set({ backfilledAt: new Date(Date.now() - 25 * 3_600_000) })
      .where(eq(users.apId, channel));
    const outbox = peertube.objects.get("/video-channels/sets/outbox");
    const items = [announceOf(video("broken")), announceOf(video("missed"))];

    peertube.objects.set("/video-channels/sets/outbox", { ...outbox, orderedItems: items });
    peertube.failing.set("/videos/watch/broken", 1);

    try {
      await alice.api.getUser({ params: { ref: `sets@${peertube.host}` } });
      // Sooner than a second attempt, which would step over the broken one.
      await until("the missed video", () => titled("missed"), 3000);
      peertube.failing.set("/videos/watch/broken", 1);
      const q = `${peertube.origin}/videos/watch/broken`;
      const error = await failure(alice.api.resolve({ query: { q } }));

      expect(error).toMatchObject({ status: 502, code: "remote_unavailable" });
    } finally {
      peertube.failing.clear();
    }
  });

  it("receives, changes and removes the videos of a followed channel", async () => {
    await follow(alice, `sets@${peertube.host}`, channel);
    const object = video("fresh");

    await announce(object);
    const track = await until("the new video", () => titled("fresh"));
    const feed = await alice.api.getFeed({ query: {} });

    expect(JSON.stringify(feed)).toContain(track.id);
    expect(track.counts.reposts).toBe(0);

    const renamed = video("fresh", { name: "renamed" });

    await peertube.post(shared, peertube.activity("Update", renamed, { to: [PUBLIC] }));
    expect(await until("the new name", () => titled("renamed"))).toMatchObject({ id: track.id });

    // Another server has no say over it.
    const mona = await startMastodon("mona");

    try {
      await mona.post(shared, mona.activity("Delete", object.id, { to: [PUBLIC] }));
      await sleep(800);
      expect(await titled("renamed")).toBeDefined();
    } finally {
      await mona.stop();
    }

    await peertube.post(shared, peertube.activity("Delete", object.id, { to: [PUBLIC] }));
    await until("the video to go", async () => !(await titled("renamed")));
  });

  it("shows videos to people who follow the account instead of the channel", async () => {
    const bob = await server.join("bob");

    await bob.api.resolve({ query: { q: peertube.actorId } });
    await follow(bob, peertube.handle, peertube.actorId);
    await peertube.post(shared, peertube.create(video("by-account")));
    const track = await until("the video", () => titled("by-account"));

    await until("it in the feed", async () =>
      JSON.stringify(await bob.api.getFeed({ query: {} })).includes(track.id),
    );
  });

  it("makes no track of a video that can't be played", async () => {
    await announce(video("silent", { url: playlist(file(720, 900, "video")) }));
    await announce(video("private", { to: [`${channel}/followers`], cc: [] }));
    await announce(video("last"));
    await until("the last one", () => titled("last"));
    await sleep(500);
    expect(await titled("silent")).toBeUndefined();
    expect(await titled("private")).toBeUndefined();
  });
});

it("picks the file that costs a listener the least", () => {
  const url = (...files: Json[]) => pickFile(playlist(...files))?.url;

  expect(url(file(144, 50, "audio", "video"), file(0, 100, "audio"))).toMatch("/0.mp4");
  expect(url(file(720, 900, "audio", "video"), file(144, 50, "audio", "video"))).toMatch(
    "/144.mp4",
  );
  expect(url(file(720, 900), file(360, 300))).toMatch("/360.mp4");
  expect(url(file(720, 900, "video"))).toBeUndefined();
  expect(pickFile([{ mediaType: "video/mp4", href: "javascript:alert(1)" }])).toBeNull();
  expect(pickFile(null)).toBeNull();
});
