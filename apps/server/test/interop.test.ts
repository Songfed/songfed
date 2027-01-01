import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  type Instance,
  PASSWORD,
  type Person,
  publishTrack,
  sleep,
  startInstance,
  until,
} from "./harness.ts";
import { type Json, PUBLIC, startMastodon } from "./mastodon.ts";

let server: Instance;
let alice: Person;
let mastodon: Awaited<ReturnType<typeof startMastodon>>;
let inbox: string;
let shared: string;
let actor: string;

beforeAll(async () => {
  server = await startInstance();
  alice = await server.join("alice");
  mastodon = await startMastodon();
  actor = `${server.origin}/ap/users/${alice.me.id}`;
  inbox = `${actor}/inbox`;
  shared = `${server.origin}/ap/inbox`;
});
afterAll(async () => {
  await mastodon?.stop();
  await server?.stop();
});

const got = (what: string, match: (activity: Json) => boolean) =>
  until(what, async () => mastodon.received.find(match));
/** Looks up a person on a server that is not known here yet. */
const find = async (handle: string) => {
  const found = await alice.api.resolve({ query: { q: `@${handle}` } });

  if (found.type !== "user") {
    throw new Error(`${handle} was not found`);
  }

  return found.user;
};

const objectOf = (activity: Json) => activity.object as Json;

describe("with a Mastodon-style server", () => {
  it("accepts a follow, falling back to the older signatures", async () => {
    const follow = mastodon.activity("Follow", actor);

    expect((await mastodon.post(inbox, follow)).status).toBe(202);
    const answer = await got("the Accept", (a) => a.type === "Accept");

    expect(answer).toMatchObject({
      actor,
      object: { id: follow.id, type: "Follow", actor: mastodon.actorId },
    });
    const [follower] = (await server.anonymous().listFollowers({ params: { ref: "alice" } })).items;

    expect(follower).toMatchObject({
      handle: mastodon.handle,
      avatarUrl: `${mastodon.origin}/avatar.png`,
    });
    const profile = await alice.api.getUser({ params: { ref: mastodon.handle } });

    expect(profile.bioHtml).toBe("<p>Hello there</p>");
    expect(profile.links).toEqual([
      { label: "Web", url: "https://mona.example/", verifiedAt: null },
    ]);
  });

  it("delivers a track that Mastodon can show and play", async () => {
    const track = await publishTrack(alice, "For Mona", {
      tags: ["dub"],
      description: "Late <night> set",
    });
    const activity = await got(
      "the Create",
      (a) => a.type === "Create" && objectOf(a).name === "For Mona",
    );
    const object = objectOf(activity);

    // The rules of Mastodon's status parser: see app/lib/activitypub there.
    expect(object).toMatchObject({
      type: "Audio",
      id: `${server.origin}/ap/tracks/${track.id}`,
      attributedTo: actor,
    });
    expect([object.to].flat()).toContain(PUBLIC);
    expect([object.cc].flat()).toContain(`${actor}/followers`);
    expect(object.summary).toBe("<p>Late &#60;night&#62; set</p>");
    const page = [object.url]
      .flat()
      .find((link) => (link as Json).mediaType === "text/html") as Json;

    expect(page.href).toBe(`${server.origin}${track.path}`);
    const [player] = [object.attachment].flat() as Json[];

    expect(player).toMatchObject({ mediaType: "audio/mpeg", url: track.streamUrl });
    expect([object.tag].flat()).toMatchObject([{ type: "Hashtag", name: "#dub" }]);
    const audio = await fetch(player?.url as string);

    expect(audio.headers.get("content-type")).toBe("audio/mpeg");
  });

  it("takes a favourite, a boost, and both back", async () => {
    const track = await publishTrack(alice, "Boost me");
    const uri = `${server.origin}/ap/tracks/${track.id}`;
    const like = mastodon.activity("Like", uri);
    const boost = mastodon.activity("Announce", uri, {
      to: [PUBLIC],
      cc: [actor],
      published: new Date().toISOString(),
    });

    await mastodon.post(inbox, like);
    await mastodon.post(shared, boost);
    const counts = async () => (await alice.api.getTrack({ params: { id: track.id } })).counts;

    await until("both", async () => (await counts()).likes === 1 && (await counts()).reposts === 1);
    await mastodon.post(inbox, like); // delivered twice
    await mastodon.post(inbox, mastodon.activity("Undo", { ...like }));
    await mastodon.post(shared, mastodon.activity("Undo", { ...boost }));
    await until(
      "both undone",
      async () => (await counts()).likes === 0 && (await counts()).reposts === 0,
    );
  });

  it("shows replies as comments without the leading mention, and sends answers back", async () => {
    const track = await publishTrack(alice, "Reply to me");
    const uri = `${server.origin}/ap/tracks/${track.id}`;
    const mention = `<span class="h-card" translate="no"><a href="${server.origin}/@alice" class="u-url mention">@<span>alice</span></a></span>`;
    const tag = [{ type: "Mention", href: actor, name: `@alice@${server.domain}` }];
    const reply = mastodon.note({
      inReplyTo: uri,
      content: `<p>${mention} love this<br />so much <img src=x onerror=alert(1)></p>`,
      cc: [`${mastodon.actorId}/followers`, actor],
      tag,
    });

    await mastodon.post(inbox, mastodon.create(reply));
    const list = () => alice.api.listComments({ params: { id: track.id } });
    const comment = await until("the comment", async () => (await list()).items[0]);

    expect(comment).toMatchObject({
      text: "love this\nso much",
      user: { handle: mastodon.handle },
      originalUrl: reply.url,
    });
    expect(comment.html).not.toMatch(/img|onerror|mention/);

    await alice.api.createComment({
      params: { id: track.id },
      body: { text: "Thanks!", parentId: comment.id, timestampMs: 1000 },
    });
    const answer = await got(
      "the answer",
      (a) => a.type === "Create" && objectOf(a).inReplyTo === reply.id,
    );

    expect(objectOf(answer).content).toContain("Thanks!");
    expect([objectOf(answer).tag].flat()).toMatchObject([
      { type: "Mention", href: mastodon.actorId, name: `@${mastodon.handle}` },
    ]);

    await mastodon.post(
      inbox,
      mastodon.activity("Update", {
        ...reply,
        content: `<p>${mention} edited</p>`,
        updated: new Date().toISOString(),
      }),
    );
    await until("the edit", async () => (await list()).items.some((c) => c.text === "edited"));
    await mastodon.post(
      shared,
      mastodon.activity("Delete", { id: reply.id, type: "Tombstone" }, { to: [PUBLIC] }),
    );
    await until("the deletion", async () => (await list()).items.length === 0);
    // Our answer went with it, so Mastodon must hear about that too.
    const { id } = objectOf(answer);

    await got("the answer's deletion", (a) => a.type === "Delete" && objectOf(a).id === id);
  });

  it("pins a reply that starts with a time to that second", async () => {
    const track = await publishTrack(alice, "Listen closely");
    const mention = `<span class="h-card" translate="no"><a href="${server.origin}/@alice" class="u-url mention">@<span>alice</span></a></span>`;
    const reply = mastodon.note({
      inReplyTo: `${server.origin}/ap/tracks/${track.id}`,
      content: `<p>${mention} 0:01 right here</p>`,
      cc: [`${mastodon.actorId}/followers`, actor],
      tag: [{ type: "Mention", href: actor, name: `@alice@${server.domain}` }],
    });

    await mastodon.post(inbox, mastodon.create(reply));
    const first = async () =>
      (await alice.api.listComments({ params: { id: track.id } })).items[0] ?? null;
    const pinned = { text: "right here", timestampMs: 1000 };

    expect(await until("the comment", first)).toMatchObject(pinned);

    await mastodon.post(
      inbox,
      mastodon.activity("Update", {
        ...reply,
        content: `<p>${mention} never mind</p>`,
        updated: new Date().toISOString(),
      }),
    );
    await until("the edit", async () => (await first())?.text === "never mind");
    expect((await first())?.timestampMs).toBeNull();
  });

  it("keeps private replies out of public comments", async () => {
    const track = await publishTrack(alice, "Whispers");
    const uri = `${server.origin}/ap/tracks/${track.id}`;

    await mastodon.post(
      inbox,
      mastodon.create(
        mastodon.note({ inReplyTo: uri, content: "<p>just for you</p>", to: [actor], cc: [] }),
      ),
    );
    await mastodon.post(
      inbox,
      mastodon.create(
        mastodon.note({
          inReplyTo: uri,
          content: "<p>followers only</p>",
          to: [`${mastodon.actorId}/followers`],
          cc: [actor],
        }),
      ),
    );
    await mastodon.post(
      inbox,
      mastodon.create(mastodon.note({ inReplyTo: uri, content: "<p>for all</p>" })),
    );
    await until(
      "the public one",
      async () => (await alice.api.getTrack({ params: { id: track.id } })).counts.comments >= 1,
    );
    await sleep(500);
    expect(
      (await alice.api.listComments({ params: { id: track.id } })).items.map((c) => c.text),
    ).toEqual(["for all"]);
  });

  it("turns a followed person's audio posts into tracks", async () => {
    const audio = (await publishTrack(alice, "Source")).streamUrl;
    const post = (
      content: string,
      attachment: Json[] = [{ type: "Document", mediaType: "audio/mpeg", url: audio, name: null }],
    ) => mastodon.create(mastodon.note({ content, attachment }));

    await mastodon.post(shared, post("<p>Not followed yet</p>"));
    await alice.api.follow({ params: { ref: mastodon.handle } });
    const follow = await got("the Follow", (a) => a.type === "Follow");

    expect(follow.object).toBe(mastodon.actorId);
    await mastodon.post(inbox, mastodon.activity("Accept", follow));
    await until(
      "the follow",
      async () =>
        (await alice.api.getUser({ params: { ref: mastodon.handle } })).viewer?.follow ===
        "following",
    );
    const shown = post(
      '<p>My new beat</p><p><a href="https://x.example/tags/beats" class="mention hashtag" rel="tag">#<span>beats</span></a></p>',
    );

    await mastodon.post(shared, shown);
    await mastodon.post(shared, post("<p>Only words</p>", []));
    await mastodon.post(
      shared,
      post("<p>A photo</p>", [
        { type: "Document", mediaType: "image/png", url: `${mastodon.origin}/x.png` },
      ]),
    );
    const [item] = await until("the track", async () => {
      const { items } = await alice.api.listUserTracks({ params: { ref: mastodon.handle } });

      return items.length > 0 && items;
    });

    await sleep(500);
    expect(
      (await alice.api.listUserTracks({ params: { ref: mastodon.handle } })).items.map(
        (t) => t.title,
      ),
    ).toEqual(["My new beat"]);
    expect(item).toMatchObject({ isLocal: false, streamUrl: audio, slug: "my-new-beat" });

    await alice.api.like({ params: { id: item?.id ?? "" } });
    expect((await got("our Like", (a) => a.type === "Like")).object).toBe(objectOf(shown).id);
  });

  it("sends follows to the person's own inbox, which Funkwhale needs", async () => {
    await alice.api.unfollow({ params: { ref: mastodon.handle } });
    const undo = await got("the Undo", (a) => a.type === "Undo" && objectOf(a).type === "Follow");

    expect(mastodon.paths.get(undo)).toBe("/users/mona/inbox");
    const before = mastodon.received.length;

    await alice.api.follow({ params: { ref: mastodon.handle } });
    const follow = await until("the Follow", async () =>
      mastodon.received.slice(before).find((a) => a.type === "Follow"),
    );

    expect(mastodon.paths.get(follow)).toBe("/users/mona/inbox");
    await mastodon.post(inbox, mastodon.activity("Accept", follow));
    await until("the answer", async () => {
      const { viewer } = await alice.api.getUser({ params: { ref: mastodon.handle } });

      return viewer?.follow === "following";
    });
  });

  it("keeps comments on unlisted tracks out of public timelines", async () => {
    const bea = await server.join("bea");
    const track = await publishTrack(alice, "Quiet", { visibility: "unlisted" });
    const target = `${server.origin}/ap/tracks/${track.id}`;
    const note = mastodon.note({ inReplyTo: target, content: "<p>First</p>", cc: [actor] });

    await mastodon.post(inbox, mastodon.create(note));
    const parent = await until("her comment", async () => {
      const { items } = await alice.api.listComments({ params: { id: track.id } });

      return items[0];
    });

    await bea.api.createComment({
      params: { id: track.id },
      body: { text: "Shh", parentId: parent.id },
    });
    const reply = await got(
      "the reply",
      (a) => a.type === "Create" && /Shh/.test(String(objectOf(a).content)),
    );

    expect([objectOf(reply).to].flat()).not.toContain(PUBLIC);
    expect([objectOf(reply).cc].flat()).toContain(PUBLIC);
  });

  it("tells every known server when an account is deleted", async () => {
    const gone = await server.join("lonely");

    await gone.api.follow({ params: { ref: mastodon.handle } });
    await got("the Follow", (a) => a.type === "Follow" && String(a.actor).endsWith(gone.me.id));
    await gone.api.unfollow({ params: { ref: mastodon.handle } });
    await gone.api.deleteMe({ body: { password: PASSWORD } });
    await got("the Delete", (a) => a.type === "Delete" && String(a.actor).endsWith(gone.me.id));
  });

  it("refuses forged and altered requests", async () => {
    const track = await publishTrack(alice, "Guarded");
    const uri = `${server.origin}/ap/tracks/${track.id}`;
    const like = mastodon.activity("Like", uri);
    const altered = await mastodon.post(inbox, like, {
      body: JSON.stringify({
        "@context": "https://www.w3.org/ns/activitystreams",
        ...like,
        extra: 1,
      }),
    });

    expect(altered.status).toBe(401);
    const unsigned = await fetch(inbox, {
      method: "POST",
      headers: { "content-type": "application/activity+json" },
      body: JSON.stringify({ "@context": "https://www.w3.org/ns/activitystreams", ...like }),
    });

    expect(unsigned.status).toBe(401);
    // Signed by Mona, but claiming to be Alice.
    const forged = await mastodon.post(inbox, { ...mastodon.activity("Delete", uri), actor });

    expect(forged.status).toBeGreaterThanOrEqual(400);
    // Signed properly, about something that is not hers.
    await mastodon.post(inbox, mastodon.activity("Delete", uri));
    await mastodon.post(
      inbox,
      mastodon.activity("Update", {
        type: "Audio",
        id: uri,
        attributedTo: mastodon.actorId,
        name: "Taken over",
        to: [PUBLIC],
      }),
    );
    await sleep(1000);
    const now = await alice.api.getTrack({ params: { id: track.id } });

    expect(now).toMatchObject({ title: "Guarded", counts: { likes: 0 } });
  });

  it("believes nothing that a hostile server says about others", async () => {
    // Mona's server turns hostile. Alice follows Victor on another one.
    const victor = await startMastodon("victor");

    try {
      const known = await find(victor.handle);

      await alice.api.follow({ params: { ref: known.id } });
      const theirs = {
        ...victor.note({
          attachment: [
            { type: "Document", mediaType: "audio/mpeg", url: `${mastodon.origin}/evil.mp3` },
          ],
        }),
        name: "Not by Victor",
      };
      const fakeVictor = { ...victor.actor, name: "Hacked", inbox: `${mastodon.actorId}/inbox` };
      const attacks = [
        mastodon.activity("Announce", theirs, { to: [PUBLIC] }), // someone else's track, included in full
        mastodon.create(theirs),
        mastodon.create({
          ...theirs,
          id: `${mastodon.actorId}/statuses/1`,
          attributedTo: { ...fakeVictor, "@context": undefined },
        }),
        mastodon.activity("Update", { ...fakeVictor, "@context": undefined }, { to: [PUBLIC] }),
        mastodon.activity("Delete", victor.actorId, { to: [PUBLIC] }),
        mastodon.activity("Undo", { type: "Follow", actor, object: victor.actorId }),
        mastodon.activity("Accept", { type: "Follow", actor, object: victor.actorId }),
      ];

      for (const attack of attacks) {
        await mastodon.post(shared, attack);
      }

      // A real object on the hostile server that names Victor as its author, passed on by Mona.
      const planted = { ...theirs, id: `${mastodon.origin}/planted`, attributedTo: fakeVictor };

      mastodon.objects.set("/planted", planted);
      await mastodon.post(shared, mastodon.activity("Announce", `${mastodon.origin}/planted`));
      await sleep(1500);
      const after = await alice.api.getUser({ params: { ref: victor.handle } });

      expect(after).toMatchObject({
        displayName: "Mona :verified:",
        viewer: { follow: "requested" },
      });
      expect((await alice.api.listUserTracks({ params: { ref: victor.handle } })).items).toEqual(
        [],
      );
      const { items } = await alice.api.listUserTracks({ params: { ref: mastodon.handle } });

      expect(items.map((t) => t.title)).not.toContain("Not by Victor");
      expect(
        mastodon.received.some((a) => a.type === "Follow" && a.object === victor.actorId),
      ).toBe(false);
    } finally {
      await victor.stop();
    }
  });

  it("understands Funkwhale's way to accept and delete, when it is signed", async () => {
    const fred = await startMastodon("fred");
    const shown = async () =>
      (await alice.api.listUserTracks({ params: { ref: fred.handle } })).items.map((t) => t.title);
    const state = async () =>
      (await alice.api.getUser({ params: { ref: fred.handle } })).viewer?.follow ?? null;

    try {
      const { id } = await find(fred.handle);

      await alice.api.follow({ params: { ref: id } });
      const follow = await until("the Follow", async () =>
        fred.received.find((a) => a.type === "Follow"),
      );
      const madeUp = `${follow.actor}#follows/00000000-0000-4000-8000-000000000000`;
      const object = { ...follow, id: madeUp };
      const accept = { id: `${madeUp}/accept`, type: "Accept", actor: fred.actorId, object };

      expect((await mastodon.post(shared, accept)).status).toBeGreaterThanOrEqual(400); // by Mona, for Fred
      const altered = JSON.stringify({ ...accept, extra: 1 });

      expect((await fred.post(shared, accept, { body: altered })).status).toBeGreaterThanOrEqual(
        400,
      );
      expect(await state()).toBe("requested");
      expect((await fred.post(shared, accept)).status).toBe(202);
      expect(await state()).toBe("following");

      const attachment = [
        { type: "Document", mediaType: "audio/mpeg", url: `${fred.origin}/a.mp3` },
      ];
      const songs = ["One", "Two"].map((name) => fred.note({ name, attachment }));

      for (const song of songs) {
        await fred.post(shared, fred.create(song));
      }

      await until("both tracks", async () => (await shown()).length === 2);
      const ids = songs.map((song) => song.id);
      const remove = { type: "Delete", object: { type: "Audio", id: ids } };

      await mastodon.post(shared, {
        ...remove,
        id: `${mastodon.origin}/x`,
        actor: mastodon.actorId,
      });
      await mastodon.post(shared, { ...remove, id: `${fred.origin}/x`, actor: fred.actorId });
      expect(await shown()).toHaveLength(2);
      const answer = await fred.post(shared, {
        ...remove,
        id: `${fred.origin}/y`,
        actor: fred.actorId,
      });

      expect(answer.status).toBe(202);
      expect(await shown()).toEqual([]);
    } finally {
      await fred.stop();
    }
  });

  it("follows profile changes, reports and account deletion", async () => {
    await mastodon.post(
      inbox,
      mastodon.activity("Update", { ...mastodon.actor, name: "Mona II" }, { to: [PUBLIC] }),
    );
    await until(
      "the new name",
      async () =>
        (await alice.api.getUser({ params: { ref: mastodon.handle } })).displayName === "Mona II",
    );
    const track = await publishTrack(alice, "Discussed");
    const comment = await alice.api.createComment({
      params: { id: track.id },
      body: { text: "Rude words" },
    });
    const uris = [actor, `${server.origin}/ap/comments/${comment.id}`];
    const reported = async (where: string) =>
      (await server.running.app.db.execute(`select 1 from reports where ${where}`)).length === 1;

    await mastodon.post(shared, mastodon.activity("Flag", uris, { content: "Rude" }));
    await until("the comment report", () =>
      reported("details = 'Rude' and target_type = 'comment' and comment_id is not null"),
    );
    await mastodon.post(shared, mastodon.activity("Flag", [actor], { content: "Spam account" }));
    await until("the report", () => reported("details = 'Spam account'"));
    await mastodon.post(shared, mastodon.activity("Delete", mastodon.actorId, { to: [PUBLIC] }));
    await until(
      "Mona to go",
      async () =>
        (await server.anonymous().listFollowers({ params: { ref: "alice" } })).items.length === 0,
    );
  });
});
