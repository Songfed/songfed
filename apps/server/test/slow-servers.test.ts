import { createServer, type Server } from "node:http";

import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";

import { jobs, users } from "../src/db/schema/index.ts";
import { freePort, type Instance, type Person, startInstance, until } from "./harness.ts";
import { startMastodon } from "./mastodon.ts";

let server: Instance;
let alice: Person;

beforeAll(async () => {
  server = await startInstance();
  alice = await server.join("alice");
});
afterAll(() => server?.stop());

it("stops reading a list of tracks that never ends", async () => {
  const mona = await startMastodon();

  try {
    const page = `${mona.origin}/page`;
    const list = { "@context": "https://www.w3.org/ns/activitystreams", type: "OrderedCollection" };

    mona.objects.set("/outbox", { ...list, id: `${mona.actorId}/outbox`, first: page });
    const empty = { ...list, type: "OrderedCollectionPage", id: page, orderedItems: [] };

    mona.objects.set("/page", { ...empty, next: page });
    await alice.api.resolve({ query: { q: mona.actorId } });
    const { db } = server.running.app;

    await until("the end", async () => {
      const [user] = await db.select().from(users).where(eq(users.apId, mona.actorId));

      return user?.backfilledAt;
    });
  } finally {
    await mona.stop();
  }
});

it("sends email while other servers don't answer", async () => {
  const port = await freePort();
  const origin = `http://localhost:${port}`;
  let asked = 0;
  const silent: Server = createServer((request, response) => {
    if (request.url?.endsWith("/outbox")) {
      return void asked++;
    }

    const id = origin + request.url;

    response.writeHead(200, { "content-type": "application/activity+json" });
    response.end(
      JSON.stringify({
        "@context": "https://www.w3.org/ns/activitystreams",
        id,
        type: "Person",
        preferredUsername: request.url?.slice(1),
        inbox: `${id}/inbox`,
        outbox: `${id}/outbox`,
      }),
    );
  });

  await new Promise<void>((resolve) => silent.listen(port, "localhost", resolve));

  try {
    for (const name of ["a", "b", "c", "d"]) {
      await alice.api.resolve({ query: { q: `${origin}/${name}` } });
    }

    await until("the first questions", async () => asked >= 2);
    const { app } = server.running;

    await app.jobs.add("send-mail", { to: "a@example.com", subject: "Hi", text: "Hi" });
    const waiting = () => app.db.select().from(jobs).where(eq(jobs.type, "send-mail"));

    await until("the email", async () => (await waiting()).length === 0, 5000);
  } finally {
    silent.close();
    silent.closeAllConnections();
  }

  expect(asked).toBeGreaterThan(0);
});
