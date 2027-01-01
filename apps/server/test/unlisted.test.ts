import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  type Instance,
  type Person,
  publishTrack,
  sleep,
  startInstance,
  until,
} from "./harness.ts";
import { startMastodon } from "./mastodon.ts";

// Only people who have the link may learn about an unlisted track.
let server: Instance;
let alice: Person;
let bob: Person;
let mona: Awaited<ReturnType<typeof startMastodon>>;

const heardOf = (id: string) => JSON.stringify(mona.received).includes(id);

beforeAll(async () => {
  server = await startInstance();
  alice = await server.join("alice");
  bob = await server.join("bob");
  mona = await startMastodon();

  // Mona follows both.
  for (const person of [alice, bob]) {
    const id = `${server.origin}/ap/users/${person.me.id}`;

    await mona.post(`${id}/inbox`, mona.activity("Follow", id));
    await until("the Accept", async () =>
      mona.received.some((a) => a.type === "Accept" && a.actor === id),
    );
  }
});
afterAll(async () => {
  await mona?.stop();
  await server?.stop();
});

describe("an unlisted track", () => {
  it("stays unknown to followers when someone comments on it", async () => {
    const { id } = await publishTrack(alice, "hidden", { visibility: "unlisted" });
    const params = { id };

    await bob.api.createComment({ params, body: { text: "nice", timestampMs: null } });
    await sleep(1500);
    expect(heardOf(id)).toBe(false);
  });

  it("stays unknown when someone takes back a repost of it", async () => {
    const { id } = await publishTrack(alice, "hidden again", { visibility: "unlisted" });

    await bob.api.repost({ params: { id } });
    await bob.api.unrepost({ params: { id } });
    await sleep(1500);
    expect(heardOf(id)).toBe(false);
  });

  it("goes on reaching followers who got it while it was public", async () => {
    const { id } = await publishTrack(alice, "was public");

    await until("the track", async () => heardOf(id));
    await alice.api.updateTrack({ params: { id }, body: { visibility: "unlisted" } });
    const comment = await bob.api.createComment({
      params: { id },
      body: { text: "still here", timestampMs: null },
    });

    await until("the comment", async () => heardOf(comment.id));
  });
});

it("hides a track that became private from the people who were told about it", async () => {
  await bob.api.markNotificationsRead();
  const { id } = await publishTrack(alice, "soon private");
  const params = { id };
  const first = await bob.api.createComment({ params, body: { text: "one", timestampMs: null } });
  const reply = { text: "two", timestampMs: null, parentId: first.id };

  await alice.api.createComment({ params, body: reply });
  const news = async (person: Person) =>
    JSON.stringify(await person.api.listNotifications({ query: {} }));

  expect(await news(bob)).toContain("soon private");
  expect((await bob.api.getMe()).unreadNotifications).toBe(1);

  await alice.api.updateTrack({ params, body: { visibility: "private" } });
  expect(await news(bob)).not.toContain(id);
  expect((await bob.api.getMe()).unreadNotifications).toBe(0);
  expect(await news(alice)).toContain("soon private");
});
