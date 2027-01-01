import { afterAll, beforeAll, expect, it } from "vitest";

import {
  type Instance,
  type Person,
  publishTrack,
  sleep,
  startInstance,
  until,
} from "./harness.ts";
import { startMastodon } from "./mastodon.ts";

let server: Instance;
let alice: Person;
let mastodon: Awaited<ReturnType<typeof startMastodon>>;

beforeAll(async () => {
  server = await startInstance();
  alice = await server.join("alice");
  mastodon = await startMastodon();
});
afterAll(async () => {
  await mastodon?.stop();
  await server?.stop();
});

const followers = async () =>
  (await server.anonymous().listFollowers({ params: { ref: "alice" } })).items.length;

it("forgets someone only when their own address is gone too, not just an inbox", async () => {
  const actor = `${server.origin}/ap/users/${alice.me.id}`;

  await mastodon.post(`${actor}/inbox`, mastodon.activity("Follow", actor));
  await until("the follower", async () => (await followers()) === 1);

  mastodon.gone.add("/inbox");
  await publishTrack(alice, "To a broken inbox");
  await sleep(1500);
  expect(await followers()).toBe(1);

  mastodon.gone.add(new URL(mastodon.actorId).pathname);
  await publishTrack(alice, "To nobody");
  await until("the follower to go", async () => (await followers()) === 0);
});
