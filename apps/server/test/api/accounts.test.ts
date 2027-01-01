import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  browser,
  failure,
  image,
  type Instance,
  PASSWORD,
  type Person,
  publishTrack,
  startInstance,
} from "../harness.ts";

let server: Instance;
let alice: Person;
const nobody = () => server.anonymous();

beforeAll(async () => {
  server = await startInstance();
  alice = await server.join("alice");
  await server.join("bob");
});
afterAll(() => server?.stop());

describe("accounts", () => {
  it("signs up, signs out and signs in by name or email", async () => {
    const { api } = await server.join("carol");

    expect((await api.getMe()).handle).toBe("carol");
    await api.logout();
    expect(await failure(api.getMe())).toMatchObject({ status: 401, code: "unauthorized" });
    await api.login({ body: { login: "Carol", password: PASSWORD } });
    await api.logout();
    await api.login({ body: { login: "CAROL@example.com", password: PASSWORD } });
    expect((await api.getMe()).email).toBe("carol@example.com");
  });

  it("explains invalid and taken values per field", async () => {
    const register = (body: object) =>
      failure(
        nobody().register({
          body: { username: "dora", email: "dora@example.com", password: PASSWORD, ...body },
        }),
      );

    expect(await register({ username: "no spaces" })).toMatchObject({
      status: 400,
      fields: { username: expect.any(String) },
    });
    expect(await register({ password: "short" })).toMatchObject({
      status: 400,
      fields: { password: expect.any(String) },
    });
    expect(await register({ username: "ALICE" })).toMatchObject({
      status: 409,
      fields: { username: expect.any(String) },
    });
    expect(await register({ email: "Alice@Example.com" })).toMatchObject({
      status: 409,
      fields: { email: expect.any(String) },
    });
    expect(await register({ username: "admin" })).toMatchObject({
      status: 400,
      fields: { username: expect.any(String) },
    });
  });

  it("gives the same answer for a wrong password and an unknown account", async () => {
    const wrong = await failure(
      nobody().login({ body: { login: "alice", password: "nope nope nope" } }),
    );
    const unknown = await failure(
      nobody().login({ body: { login: "nobody_here", password: "nope nope nope" } }),
    );

    expect(wrong).toEqual(unknown);
    expect(wrong).toMatchObject({ status: 401, code: "invalid_credentials" });
  });

  it("changes the password and ends other sessions", async () => {
    const first = await server.join("erin");
    const second = browser(server.origin);

    await second.api.login({ body: { login: "erin", password: PASSWORD } });
    expect(
      await failure(
        first.api.changePassword({
          body: { currentPassword: "wrong wrong", newPassword: "another good one" },
        }),
      ),
    ).toMatchObject({
      fields: { currentPassword: expect.any(String) },
    });
    await first.api.changePassword({
      body: { currentPassword: PASSWORD, newPassword: "another good one" },
    });
    expect((await first.api.getMe()).handle).toBe("erin");
    expect(await failure(second.api.getMe())).toMatchObject({ status: 401 });
    await second.api.login({ body: { login: "erin", password: "another good one" } });
  });

  it("edits the profile and escapes its text", async () => {
    const me = await alice.api.updateMe({
      body: {
        displayName: "Alice A",
        bio: "Hi <script>alert(1)</script> see https://example.com/x.",
        links: [{ label: "Site", url: "https://example.com" }],
      },
    });

    expect(me.displayName).toBe("Alice A");
    expect(me.bioHtml).not.toContain("<script>");
    expect(me.bioHtml).toContain('href="https://example.com/x"');
    expect(
      await failure(
        alice.api.updateMe({ body: { links: [{ label: "x", url: "javascript:alert(1)" }] } }),
      ),
    ).toMatchObject({ status: 400 });
  });

  it("stores avatars as cropped JPEGs and refuses other files", async () => {
    const me = await alice.api.setAvatar({ file: await image() });
    const response = await fetch(me.avatarUrl ?? "");

    expect(response.headers.get("content-type")).toBe("image/jpeg");
    expect(await sharp(Buffer.from(await response.arrayBuffer())).metadata()).toMatchObject({
      width: 400,
      height: 400,
      format: "jpeg",
    });
    expect(
      await failure(alice.api.setAvatar({ file: new Blob(["<svg/>"], { type: "image/png" }) })),
    ).toMatchObject({ status: 415 });
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><rect width="9" height="9"/></svg>';

    expect(await failure(alice.api.setAvatar({ file: new Blob([svg]) }))).toMatchObject({
      status: 415,
    });
    expect((await alice.api.deleteAvatar()).avatarUrl).toBeNull();
  });

  it("deletes an account and keeps its name reserved", async () => {
    const gone = await server.join("gone");

    await publishTrack(gone, "Last one");
    expect(await failure(gone.api.deleteMe({ body: { password: "wrong" } }))).toMatchObject({
      status: 400,
    });
    await gone.api.deleteMe({ body: { password: PASSWORD } });
    expect(await failure(nobody().getUser({ params: { ref: "gone" } }))).toMatchObject({
      status: 404,
    });
    expect(await failure(server.join("gone", { email: "new@example.com" }))).toMatchObject({
      status: 409,
    });
    const actor = await fetch(`${server.origin}/ap/users/${gone.me.id}`, {
      headers: { accept: "application/activity+json" },
    });

    expect(actor.status).toBe(410);
  });
});

describe("requests from other sites", () => {
  it("refuses writes but allows reads", async () => {
    const headers = {
      origin: "https://evil.example",
      cookie: alice.cookie(),
      "content-type": "application/json",
    };
    const write = await fetch(`${server.origin}/api/v1/me`, {
      method: "PATCH",
      headers,
      body: '{"displayName":"Hacked"}',
    });

    expect(write.status).toBe(403);
    expect((await alice.api.getMe()).displayName).toBe("Alice A");
    expect((await fetch(`${server.origin}/api/v1/instance`, { headers })).status).toBe(200);
  });
  it("refuses NUL characters, which the database can't store", async () => {
    const calls = [
      nobody().search({ query: { q: "a\0b" } }),
      nobody().getUser({ params: { ref: "a\0b" } }),
      alice.api.updateMe({ body: { displayName: "a\0b" } }),
    ];

    // All at once: a call that fails while nobody waits for it yet fails the whole run.
    for (const refusal of await Promise.all(calls.map(failure))) {
      expect(refusal).toMatchObject({ status: 400 });
    }
  });

  it("answers unknown paths, bad JSON and bad cursors in the usual shape", async () => {
    expect(await (await fetch(`${server.origin}/api/v1/nope`)).json()).toMatchObject({
      error: { code: "not_found" },
    });
    const bad = await fetch(`${server.origin}/api/v1/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{",
    });

    expect(bad.status).toBe(400);
    expect(
      await failure(nobody().listLatestTracks({ query: { cursor: "garbage" } })),
    ).toMatchObject({
      status: 400,
    });
    expect(await failure(nobody().getTrack({ params: { id: "not-a-uuid" } }))).toMatchObject({
      status: 400,
    });
  });
});

describe("server", () => {
  it("describes itself", async () => {
    expect(await nobody().getInstance()).toMatchObject({
      registrationOpen: true,
      domain: server.domain,
      emailEnabled: false,
    });
    expect((await (await fetch(`${server.origin}/readyz`)).json()).ok).toBe(true);
    const doc = await (await fetch(`${server.origin}/api/openapi.json`)).json();

    expect(Object.keys(doc.paths).length).toBeGreaterThan(50);
    expect((await fetch(`${server.origin}/some-page`)).status).toBe(502); // no web UI in this test
  });
});
