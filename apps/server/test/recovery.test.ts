import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

import { comments, tracks, users } from "../src/db/schema/index.ts";
import { syncTrack } from "../src/federation/deliver/index.ts";
import { eraseRemoteUser } from "../src/federation/erase.ts";
import { processTrack } from "../src/services/processing.ts";
import { type Instance, type Person, publishTrack, startInstance, until } from "./harness.ts";
import { type Json, startMastodon } from "./mastodon.ts";

let server: Instance;
let alice: Person;
let bob: Person;
let mona: Awaited<ReturnType<typeof startMastodon>>;
let nora: Awaited<ReturnType<typeof startMastodon>>;

beforeAll(async () => {
  server = await startInstance();
  alice = await server.join("alice");
  bob = await server.join("bob");
  mona = await startMastodon("mona");
  nora = await startMastodon("nora");
  const actor = `${server.origin}/ap/users/${alice.me.id}`;

  await mona.post(`${actor}/inbox`, mona.activity("Follow", actor));
  await nora.post(`${actor}/inbox`, nora.activity("Follow", actor));
  await until("the followers", async () => {
    const { items } = await alice.api.listFollowers({ params: { ref: "alice" } });

    return items.length === 2;
  });
});
afterAll(async () => {
  await mona?.stop();
  await nora?.stop();
  await server?.stop();
});

const objectId = (activity: Json) => (activity.object as Json).id;
const createsOf = (id: string) =>
  nora.received.filter(
    (a) => a.type === "Create" && objectId(a) === `${server.origin}/ap/tracks/${id}`,
  );

it("publishes a track when the server stopped between converting and publishing it", async () => {
  const { db } = server.running.app;
  const { id } = await publishTrack(alice, "Interrupted");

  await db.update(tracks).set({ publishedAt: null }).where(eq(tracks.id, id));
  await processTrack(server.running.app, id);
  const [row] = await db.select().from(tracks).where(eq(tracks.id, id));

  expect(row?.publishedAt).not.toBeNull();
});

it("announces a track later when its announcement can't be queued at first", async () => {
  const { app } = server.running;
  const { id } = await publishTrack(alice, "Second try");

  await until("the first announcement", async () => createsOf(id).length === 1);
  await app.db.update(tracks).set({ announcedAt: null }).where(eq(tracks.id, id));
  const createContext = app.federation.createContext.bind(app.federation);
  let failures = 0;
  const failing = vi.spyOn(app.federation, "createContext").mockImplementation(((
    ...args: Parameters<typeof createContext>
  ) => {
    const context = createContext(...args);

    return Object.assign(context, {
      sendActivity: () => {
        failures++;
        failing.mockRestore();

        return Promise.reject(new Error("the database is away"));
      },
    });
  }) as never);

  await syncTrack(app, id);
  await until("the next announcement", async () => createsOf(id).length === 2);
  expect(failures).toBe(1);
});

it("withdraws answers to someone on another server whose account is gone", async () => {
  const { app } = server.running;
  const track = await publishTrack(alice, "Discussed");
  const [remote] = await app.db.select().from(users).where(eq(users.apId, mona.actorId));
  const [question] = await app.db
    .insert(comments)
    .values({
      trackId: track.id,
      userId: remote!.id,
      text: "Which synth?",
      html: "<p>Which synth?</p>",
      apId: `${mona.actorId}/statuses/1`,
    })
    .returning();
  const answer = await bob.api.createComment({
    params: { id: track.id },
    body: { text: "A Juno", parentId: question!.id },
  });
  const uri = `${server.origin}/ap/comments/${answer.id}`;

  await eraseRemoteUser(app, remote!);
  const gone = await fetch(uri, { headers: { accept: "application/activity+json" } });

  expect(gone.status).toBe(410);
  await until("the Delete", async () =>
    nora.received.find((a) => a.type === "Delete" && objectId(a) === uri),
  );
});
