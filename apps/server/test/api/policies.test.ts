import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  browser,
  failure,
  type Instance,
  PASSWORD,
  type Person,
  startInstance,
} from "../harness.ts";

let server: Instance;
let boss: Person;
let bob: Person;

const privacy = { params: { kind: "privacy" } } as const;
const terms = { params: { kind: "terms" } } as const;
const nobody = () => server.anonymous();
const publish = (kind: "privacy" | "terms", text: string, who = boss) =>
  who.api.adminSetPolicy({ params: { kind }, body: { text } });

beforeAll(async () => {
  server = await startInstance({
    INSTANCE_NAME: "Night & Shift",
    CONTACT_EMAIL: "hello@example.com",
  });
  boss = await server.join("boss");
  bob = await server.join("bob");
  await server.running.app.db.execute(
    "update accounts set role = 'admin' where email like 'boss%'",
  );
});
afterAll(() => server?.stop());

describe("privacy policy", () => {
  it("starts with a standard text about this server", async () => {
    const { html, updatedAt } = await nobody().getPolicy(privacy);

    expect(updatedAt).toBeNull();
    expect(html).toContain("Night &amp; Shift");
    expect(html).toContain('<a href="mailto:hello@example.com">');
    expect(html).toContain("<h2>Cookies</h2>");
    expect(html).not.toContain("{{");
  });

  it("is replaced by an admin, and only by an admin", async () => {
    expect(await failure(bob.api.adminGetPolicy(privacy))).toMatchObject({ status: 403 });
    expect(await failure(publish("privacy", "Mine", bob))).toMatchObject({ status: 403 });
    expect(await failure(bob.api.adminDeletePolicy(privacy))).toMatchObject({ status: 403 });
    expect(await failure(publish("privacy", "   "))).toMatchObject({
      status: 400,
      fields: { text: expect.stringContaining("Write a text") },
    });

    await publish("privacy", "# Title\n\nWe keep **nothing**.");
    const { html, updatedAt } = await nobody().getPolicy(privacy);

    expect(html).toBe("<h2>Title</h2>\n<p>We keep <strong>nothing</strong>.</p>\n");
    expect(Date.parse(updatedAt ?? "")).toBeGreaterThan(Date.now() - 60_000);
  });

  it("never shows scripts or unsafe links", async () => {
    await publish(
      "privacy",
      '<script>alert(1)</script>\n\n<img src=x onerror="alert(1)">\n\n[a](javascript:alert(1)) [b](/terms)',
    );
    const { html } = await nobody().getPolicy(privacy);

    expect(html).not.toMatch(/script|onerror|<img/);
    expect(html).toContain('<a href="/terms">b</a>');
  });

  it("follows the software again after going back, or after saving the standard text", async () => {
    const { text } = await boss.api.adminDeletePolicy(privacy);

    expect(text).toContain("## Cookies");
    expect(await publish("privacy", text.replaceAll("\n", "\r\n"))).toMatchObject({
      text,
      updatedAt: null,
    });
  });
});

describe("terms", () => {
  const signUp = (username: string, acceptTerms?: boolean) =>
    browser(server.origin).api.register({
      body: { username, email: `${username}@example.com`, password: PASSWORD, acceptTerms },
    });
  const acceptedAt = async (username: string) => {
    const [row] = await server.running.app.db.execute<{ terms_accepted_at: string | null }>(
      `select terms_accepted_at from accounts where email = '${username}@example.com'`,
    );

    return row?.terms_accepted_at;
  };

  it("don't exist until an admin publishes them", async () => {
    expect(await nobody().getInstance()).toMatchObject({ hasTerms: false });
    expect(await failure(nobody().getPolicy(terms))).toMatchObject({ status: 404 });
    expect(await boss.api.adminGetPolicy(terms)).toMatchObject({
      text: expect.stringContaining("## Copyright complaints"),
      updatedAt: null,
    });
    await signUp("early");
    expect(await acceptedAt("early")).toBeNull();
  });

  it("must be accepted to sign up, and the server remembers when", async () => {
    const { text } = await boss.api.adminGetPolicy(terms);

    expect(await publish("terms", text)).toMatchObject({ updatedAt: expect.any(String) });
    expect(await nobody().getInstance()).toMatchObject({ hasTerms: true });
    expect((await nobody().getPolicy(terms)).html).toContain("<h2>Your account</h2>");

    for (const answer of [undefined, false]) {
      expect(await failure(signUp("late", answer))).toMatchObject({
        status: 400,
        fields: { acceptTerms: expect.any(String) },
      });
    }

    await signUp("late", true);
    expect(await acceptedAt("late")).not.toBeNull();
  });

  it("can be removed again", async () => {
    await boss.api.adminDeletePolicy(terms);
    expect(await nobody().getInstance()).toMatchObject({ hasTerms: false });
    await signUp("later");
  });
});
