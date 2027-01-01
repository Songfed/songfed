import { afterAll, beforeAll, expect, it } from "vitest";

import {
  type Instance,
  PASSWORD,
  type Person,
  publishTrack,
  startInstance,
  until,
} from "./harness.ts";
import { type Json, startMastodon } from "./mastodon.ts";

let server: Instance;
let alice: Person;
let bob: Person;
let mastodon: Awaited<ReturnType<typeof startMastodon>>;

beforeAll(async () => {
  server = await startInstance();
  alice = await server.join("alice");
  bob = await server.join("bob");
  mastodon = await startMastodon();
});
afterAll(async () => {
  await mastodon?.stop();
  await server?.stop();
});

const follow = async (person: Person) => {
  const actor = `${server.origin}/ap/users/${person.me.id}`;
  const count = async () =>
    (await alice.api.listFollowers({ params: { ref: person.me.username } })).items.length;

  await mastodon.post(`${actor}/inbox`, mastodon.activity("Follow", actor));
  await until("the follower", async () => (await count()) === 1);
};
const comment = (person: Person, id: string, text: string, parentId?: string) =>
  person.api.createComment({ params: { id }, body: { text, ...(parentId ? { parentId } : {}) } });
const uriOf = ({ id }: { id: string }) => `${server.origin}/ap/comments/${id}`;
/** Waits until the other server is told, and checks that the address says it is gone. */
const withdrawn = async (uri: string) => {
  await until("the Delete", async () =>
    mastodon.received.find((a) => a.type === "Delete" && (a.object as Json).id === uri),
  );
  const answer = await fetch(uri, { headers: { accept: "application/activity+json" } });

  expect(answer.status).toBe(410);
};

it("withdraws the comments of people here when the track they are on goes away", async () => {
  await follow(alice);
  const track = await publishTrack(alice, "Short lived");
  const note = await comment(bob, track.id, "Lovely");

  await alice.api.deleteTrack({ params: { id: track.id } });
  await withdrawn(uriOf(note));
});

it("withdraws what others wrote on the tracks of an erased account, and in answer to it", async () => {
  const carol = await server.join("carol");

  await follow(carol);
  const hers = await publishTrack(carol, "By Carol");
  const onHers = await comment(bob, hers.id, "Nice one");
  const other = await publishTrack(alice, "By Alice");
  const question = await comment(carol, other.id, "Which synth?");
  const answer = await comment(bob, other.id, "A Juno", question.id);

  await carol.api.deleteMe({ body: { password: PASSWORD } });
  await withdrawn(uriOf(onHers));
  await withdrawn(uriOf(answer));
});

it("blocks people by the server they are on, even when their handle names another", async () => {
  const mona = async () => {
    const [row] = await server.running.app.db.execute<{ hidden: boolean }>(
      `select suspended_at is not null as hidden from users where ap_id = '${mastodon.actorId}'`,
    );

    return row?.hidden;
  };

  await server.running.app.db.execute(
    `update accounts set role = 'admin' where user_id = '${alice.me.id}'`,
  );
  await server.running.app.db.execute(
    `update users set domain = 'handles.example' where ap_id = '${mastodon.actorId}'`,
  );
  const host = new URL(mastodon.actorId).host;
  const block = (domain: string) =>
    alice.api.adminBlockDomain({ params: { domain }, body: { reason: "test" } });

  await block(host);
  expect(await mona()).toBe(true);
  await block("handles.example");
  await alice.api.adminUnblockDomain({ params: { domain: host } });
  expect(await mona()).toBe(true); // the other block still holds
  await alice.api.adminUnblockDomain({ params: { domain: "handles.example" } });
  expect(await mona()).toBe(false);
});
