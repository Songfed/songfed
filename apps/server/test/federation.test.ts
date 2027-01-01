import { Person as RemotePerson } from "@fedify/vocab";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { persistActor } from "../src/federation/remote/people.ts";
import {
  failure,
  type Instance,
  PASSWORD,
  type Person,
  publishTrack,
  sleep,
  startInstance,
  until,
} from "./harness.ts";

// Two complete servers with their own databases, talking over HTTP.
let one: Instance;
let two: Instance;
let alice: Person; // on one
let bob: Person; // on two

beforeAll(async () => {
  [one, two] = await Promise.all([startInstance(), startInstance()]);
  alice = await one.join("alice");
  bob = await two.join("bob");
});
afterAll(async () => {
  await Promise.all([one?.stop(), two?.stop()]);
});

const accept = { headers: { accept: "application/activity+json" } };
const aliceThere = () => `alice@${one.domain}`;
const bobThere = () => `bob@${two.domain}`;
/** Bob's server's copy of one of Alice's tracks. */
const copyOf = (title: string) =>
  until(`${title} to arrive`, async () =>
    (await bob.api.listUserTracks({ params: { ref: aliceThere() } })).items.find(
      (t) => t.title === title,
    ),
  );
const gone = (title: string) =>
  until(
    `${title} to go`,
    async () =>
      !(await bob.api.listUserTracks({ params: { ref: aliceThere() } })).items.some(
        (t) => t.title === title,
      ),
  );

describe("discovery endpoints", () => {
  it("serves WebFinger, NodeInfo and the actor", async () => {
    const finger = await (
      await fetch(`${one.origin}/.well-known/webfinger?resource=acct:alice@${one.domain}`)
    ).json();
    const self = finger.links.find((link: { rel: string }) => link.rel === "self");

    expect(self.href).toBe(`${one.origin}/ap/users/${alice.me.id}`);
    const actor = await (await fetch(self.href, accept)).json();

    expect(actor).toMatchObject({
      type: "Person",
      preferredUsername: "alice",
      url: `${one.origin}/@alice`,
    });
    expect(actor.publicKey.publicKeyPem).toContain("BEGIN PUBLIC KEY");
    expect(actor.endpoints.sharedInbox).toBe(`${one.origin}/ap/inbox`);
    const known = await (await fetch(`${one.origin}/.well-known/nodeinfo`)).json();
    const info = await (await fetch(known.links[0].href)).json();

    expect(info).toMatchObject({ protocols: ["activitypub"], openRegistrations: true });
    expect(
      (await fetch(`${one.origin}/.well-known/webfinger?resource=acct:nobody@${one.domain}`))
        .status,
    ).toBe(404);
  });

  it("serves pages as JSON to servers and redirects people to pages", async () => {
    const track = await publishTrack(alice, "Negotiated", {
      tags: ["techno"],
      license: "cc-by",
      description: "About it",
    });
    const object = await (await fetch(`${one.origin}${track.path}`, accept)).json();

    expect(object).toMatchObject({
      type: "Audio",
      id: `${one.origin}/ap/tracks/${track.id}`,
      name: "Negotiated",
      duration: "PT3S",
    });
    // Mastodon builds its player from this attachment.
    const attachment = [object.attachment].flat()[0];

    expect(attachment).toMatchObject({
      type: "Document",
      mediaType: "audio/mpeg",
      url: track.streamUrl,
    });
    expect((await (await fetch(`${one.origin}/@alice`, accept)).json()).type).toBe("Person");
    const page = await fetch(`${one.origin}/ap/tracks/${track.id}`, {
      headers: { accept: "text/html" },
      redirect: "manual",
    });

    expect(page.status).toBe(302);
    expect(page.headers.get("location")).toBe(track.path);
    const outbox = await (
      await fetch(`${one.origin}/ap/users/${alice.me.id}/outbox?cursor=0`, accept)
    ).json();

    expect([outbox.orderedItems].flat()[0]).toMatchObject({
      type: "Create",
      object: { name: "Negotiated" },
    });
  });
});

describe("between two servers", () => {
  it("finds a person by handle and by link, with their older tracks", async () => {
    await alice.api.updateMe({ body: { displayName: "Alice", bio: "Makes noise" } });
    const byHandle = await bob.api.resolve({ query: { q: `@${aliceThere()}` } });

    expect(byHandle).toMatchObject({
      type: "user",
      user: { handle: aliceThere(), displayName: "Alice", bio: "Makes noise", isLocal: false },
    });
    const byLink = await bob.api.resolve({ query: { q: `${one.origin}/@alice` } });

    expect(byLink).toMatchObject({ user: { id: byHandle.type === "user" && byHandle.user.id } });
    const old = await copyOf("Negotiated");

    expect(old).toMatchObject({
      license: "cc-by",
      tags: ["techno"],
      description: "About it",
      originDomain: one.domain,
      durationMs: expect.any(Number),
    });
    expect(await failure(bob.api.resolve({ query: { q: `@nobody@${one.domain}` } }))).toMatchObject(
      {
        status: 404,
      },
    );
  });

  it("keeps a new person who is looked up several times at the same moment", async () => {
    const { app } = two.running;

    for (let round = 0; round < 10; round++) {
      const id = new URL(`https://tapegarden.example/users/${round}`);
      const actor = new RemotePerson({
        id,
        preferredUsername: `popular${round}`,
        inbox: new URL(`${id.href}/inbox`),
      });
      const saved = await Promise.all(Array.from({ length: 5 }, () => persistActor(app, actor)));

      expect(new Set(saved.map((user) => user?.id)).size).toBe(1);
      expect(await persistActor(app, actor)).toMatchObject({
        username: `popular${round}`,
        deletedAt: null,
      });
    }
  });

  it("follows and receives new tracks, edits and removals", async () => {
    expect((await bob.api.follow({ params: { ref: aliceThere() } })).viewer?.follow).toBe(
      "requested",
    );
    await until(
      "the follow to be accepted",
      async () =>
        (await bob.api.getUser({ params: { ref: aliceThere() } })).viewer?.follow === "following",
    );
    expect((await alice.api.listNotifications()).items[0]).toMatchObject({
      type: "follow",
      actor: { handle: bobThere() },
    });

    const track = await publishTrack(alice, "Fresh");
    const copy = await copyOf("Fresh");

    expect(copy).toMatchObject({
      isLocal: false,
      streamUrl: track.streamUrl,
      originalUrl: `${one.origin}${track.path}`,
    });
    expect((await bob.api.getFeed()).items[0]).toMatchObject({
      type: "track",
      actor: { handle: aliceThere() },
      track: { title: "Fresh" },
    });
    const drawn = await until("the waveform", async () => {
      const now = await bob.api.getTrack({ params: { id: copy.id } });

      return now.waveform && now;
    });

    expect(drawn.waveform).toHaveLength(500);

    await alice.api.updateTrack({ params: { id: track.id }, body: { title: "Fresher" } });
    expect((await copyOf("Fresher")).id).toBe(copy.id);
    // Private again: other servers must drop it. Public again: it comes back.
    await alice.api.updateTrack({ params: { id: track.id }, body: { visibility: "private" } });
    await gone("Fresher");
    await alice.api.updateTrack({ params: { id: track.id }, body: { visibility: "public" } });
    await copyOf("Fresher");
    await alice.api.deleteTrack({ params: { id: track.id } });
    await gone("Fresher");
  });

  it("never sends private or unlisted tracks", async () => {
    await publishTrack(alice, "Hidden", { visibility: "private" });
    await publishTrack(alice, "Unlisted", { visibility: "unlisted" });
    await publishTrack(alice, "Marker");
    await copyOf("Marker");
    const titles = (await bob.api.listUserTracks({ params: { ref: aliceThere() } })).items.map(
      (t) => t.title,
    );

    expect(titles).not.toContain("Hidden");
    expect(titles).not.toContain("Unlisted");
  });

  it("carries likes and reposts, and takes them back", async () => {
    const track = await publishTrack(alice, "Reacted");
    const copy = await copyOf("Reacted");
    const counts = async () => (await alice.api.getTrack({ params: { id: track.id } })).counts;

    await bob.api.like({ params: { id: copy.id } });
    await bob.api.repost({ params: { id: copy.id } });
    await until(
      "both to arrive",
      async () => (await counts()).likes === 1 && (await counts()).reposts === 1,
    );
    const types = (await alice.api.listNotifications()).items
      .slice(0, 2)
      .map((n) => n.type)
      .sort();

    expect(types).toEqual(["like", "repost"]);
    await bob.api.unlike({ params: { id: copy.id } });
    await bob.api.unrepost({ params: { id: copy.id } });
    await until(
      "both to be undone",
      async () => (await counts()).likes === 0 && (await counts()).reposts === 0,
    );
    await bob.api.like({ params: { id: copy.id } });
    await until("the second like", async () => (await counts()).likes === 1);
  });

  it("carries timed comments, replies and deletions both ways", async () => {
    const track = await publishTrack(alice, "Talked about");
    const copy = await copyOf("Talked about");
    const here = () =>
      alice.api.listComments({ params: { id: track.id }, query: { sort: "oldest" } });
    const there = () =>
      bob.api.listComments({ params: { id: copy.id }, query: { sort: "oldest" } });

    await bob.api.createComment({
      params: { id: copy.id },
      body: { text: "This bit & that\nline two", timestampMs: 2000 },
    });
    const arrived = await until("the comment", async () => (await here()).items[0]);

    expect(arrived).toMatchObject({
      text: "This bit & that\nline two",
      timestampMs: 2000,
      user: { handle: bobThere() },
    });
    const notices = (await alice.api.listNotifications()).items;

    expect(notices.find((n) => n.comment?.id === arrived.id)?.type).toBe("comment");

    await alice.api.createComment({
      params: { id: track.id },
      body: { text: "Thank you", parentId: arrived.id },
    });
    const reply = await until("the reply", async () => (await there()).items[1]);

    expect(reply).toMatchObject({
      text: "Thank you",
      user: { handle: aliceThere() },
      parentId: (await there()).items[0]?.id,
    });
    expect((await bob.api.listNotifications()).items[0]).toMatchObject({ type: "reply" });

    const mine = (await there()).items[0];

    await bob.api.deleteComment({ params: { id: mine?.id ?? "" } });
    await until("the deletion", async () => (await here()).items.length === 0);
  });

  it("passes a comment on to the track's other followers", async () => {
    const three = await startInstance();

    try {
      const cleo = await three.join("cleo");

      await cleo.api.resolve({ query: { q: aliceThere() } });
      await cleo.api.follow({ params: { ref: aliceThere() } });
      await until(
        "cleo to follow",
        async () =>
          (await cleo.api.getUser({ params: { ref: aliceThere() } })).viewer?.follow ===
          "following",
      );
      await publishTrack(alice, "Shared talk");
      const atBob = await copyOf("Shared talk");
      const atCleo = await until("cleo's copy", async () =>
        (await cleo.api.listUserTracks({ params: { ref: aliceThere() } })).items.find(
          (t) => t.title === "Shared talk",
        ),
      );

      // Cleo's server has never heard of Bob.
      await bob.api.createComment({ params: { id: atBob.id }, body: { text: "Hello from two" } });
      const seen = await until(
        "the forwarded comment",
        async () => (await cleo.api.listComments({ params: { id: atCleo.id } })).items[0],
      );

      expect(seen).toMatchObject({ text: "Hello from two", user: { handle: bobThere() } });
    } finally {
      await three.stop();
    }
  });

  it("asks for approval across servers", async () => {
    const shy = await one.join("shy");

    await shy.api.updateMe({ body: { requiresFollowApproval: true } });
    await bob.api.resolve({ query: { q: `shy@${one.domain}` } });
    await bob.api.follow({ params: { ref: `shy@${one.domain}` } });
    await until("the request", async () => (await shy.api.listFollowRequests()).items.length === 1);
    await shy.api.acceptFollowRequest({ params: { ref: bobThere() } });
    await until(
      "the approval",
      async () =>
        (await bob.api.getUser({ params: { ref: `shy@${one.domain}` } })).viewer?.follow ===
        "following",
    );
    expect((await bob.api.listNotifications()).items[0]).toMatchObject({ type: "follow_accepted" });
  });

  it("keeps a follow and its notification together when saving fails", async () => {
    const picky = await one.join("picky");
    const ref = `picky@${one.domain}`;
    const state = async () => (await bob.api.getUser({ params: { ref } })).viewer?.follow;
    const told = async () =>
      (await bob.api.listNotifications()).items.some(
        (n) => n.type === "follow_accepted" && n.actor.handle === ref,
      );

    await picky.api.updateMe({ body: { requiresFollowApproval: true } });
    await bob.api.resolve({ query: { q: ref } });
    await bob.api.follow({ params: { ref } });
    await until(
      "the request",
      async () => (await picky.api.listFollowRequests()).items.length === 1,
    );
    const { db } = two.running.app;

    await db.execute("alter table notifications add constraint broken check (false) not valid");
    await picky.api.acceptFollowRequest({ params: { ref: bobThere() } });
    await sleep(1500);
    expect(await state()).toBe("requested");
    await db.execute("alter table notifications drop constraint broken");
    await until("the second try", async () => (await state()) === "following");
    expect(await told()).toBe(true);
  });

  it("ends follows with a block and refuses new contact", async () => {
    const eve = await two.join("eve");
    const eveThere = `eve@${two.domain}`;
    const follow = () => eve.api.getUser({ params: { ref: aliceThere() } });

    await eve.api.follow({ params: { ref: aliceThere() } });
    await until("eve to follow", async () => (await follow()).viewer?.follow === "following");
    await alice.api.block({ params: { ref: eveThere } });
    await until("the follow to end", async () => (await follow()).viewer?.follow === "none");
    await eve.api.follow({ params: { ref: aliceThere() } });
    await until("the refusal", async () => (await follow()).viewer?.follow === "none");
    const track = await publishTrack(alice, "Not for eve");

    await copyOf("Not for eve");
    const copy = (await eve.api.listLatestTracks()).items.find((t) => t.title === "Not for eve");

    await eve.api.createComment({ params: { id: copy?.id ?? "" }, body: { text: "Let me in" } });
    await sleep(1500);
    expect((await alice.api.listComments({ params: { id: track.id } })).items).toHaveLength(0);
  });

  it("hides a blocked server and refuses its activities", async () => {
    const boss = await one.join("boss");

    await one.running.app.db.execute(
      `update accounts set role = 'admin' where user_id = '${boss.me.id}'`,
    );
    const track = await publishTrack(alice, "Fenced");
    const copy = await copyOf("Fenced");

    await boss.api.adminBlockDomain({ params: { domain: two.domain }, body: { reason: "test" } });
    expect(await failure(alice.api.getUser({ params: { ref: bobThere() } }))).toMatchObject({
      status: 404,
    });
    await bob.api.like({ params: { id: copy.id } });
    const late = await two.join("late");

    await late.api.like({ params: { id: copy.id } });
    await sleep(1500);
    expect((await alice.api.getTrack({ params: { id: track.id } })).counts.likes).toBe(0);
    await boss.api.adminUnblockDomain({ params: { domain: two.domain } });
    expect((await alice.api.getUser({ params: { ref: bobThere() } })).handle).toBe(bobThere());
  });

  it("tells other servers when an account is deleted", async () => {
    const temp = await one.join("temp");
    const ref = `temp@${one.domain}`;

    await publishTrack(temp, "Short lived");
    await bob.api.resolve({ query: { q: ref } });
    await bob.api.follow({ params: { ref } });
    await until(
      "the follow",
      async () => (await bob.api.getUser({ params: { ref } })).viewer?.follow === "following",
    );
    await temp.api.deleteMe({ body: { password: PASSWORD } });
    await until(
      "the account to go",
      async () => (await failure(bob.api.getUser({ params: { ref } }))).status === 404,
    );
  });
});
