import { addLanguage, withLanguage } from "@app/i18n/node";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { requestPasswordReset } from "../../src/services/auth/email-links.ts";
import { type Instance, type Person, startInstance } from "../harness.ts";

const wrong = { login: "nobody", password: "wrong wrong wrong" };
let server: Instance;
let boss: Person;

beforeAll(async () => {
  addLanguage("de", {
    errors: { wrongLogin: "Falsch.", enterPassword: "Passwort fehlt.", signIn: "" },
    emails: { reset: { subject: "Neues Passwort für {{server}}" } },
  });
  addLanguage("fr", { errors: { wrongLogin: "Incorrect." } });
  server = await startInstance({ INSTANCE_NAME: "Tapes" });
  boss = await server.join("boss");
  await server.running.app.db.execute("update accounts set role = 'admin'");
});
afterAll(() => server?.stop());

async function message(headers: Record<string, string>, body: object = wrong) {
  const answer = await fetch(`${server.origin}/api/v1/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  const { error } = (await answer.json()) as {
    error: { message: string; fields?: Record<string, string> };
  };

  return error.fields?.password ?? error.message;
}

describe("languages", () => {
  it("answers in the visitor's choice, then their browser's language", async () => {
    expect(await message({})).toBe("The username, email or password is not right.");
    expect(await message({ "accept-language": "it, de-AT;q=0.8" })).toBe("Falsch.");
    expect(await message({ "accept-language": "de", cookie: "lang=fr" })).toBe("Incorrect.");
    expect(await message({ "accept-language": "de" }, { login: "a", password: "" })).toBe(
      "Passwort fehlt.",
    );
  });

  it("shows English for texts nobody has translated yet", async () => {
    const answer = await fetch(`${server.origin}/api/v1/me`, {
      headers: { "accept-language": "de" },
    });

    expect(await answer.text()).toContain("Sign in to continue.");
  });

  it("uses the admin's main language for everyone else", async () => {
    await boss.api.adminUpdateSettings({ body: { language: "fr" } });
    expect(await message({})).toBe("Incorrect.");
    expect(await message({ "accept-language": "it" })).toBe("Incorrect.");
    expect(await message({ "accept-language": "de" })).toBe("Falsch.");
    await boss.api.adminUpdateSettings({ body: { language: "en" } });
  });

  it("writes emails in the account's language, then the one of the request", async () => {
    const mails: { subject: string }[] = [];
    const add = (_job: string, mail: { subject: string }) => Promise.resolve(void mails.push(mail));
    const app = { ...server.running.app, jobs: { add } } as unknown as Parameters<
      typeof requestPasswordReset
    >[0];
    const ask = (language: string) =>
      withLanguage(language, () => requestPasswordReset(app, "boss@example.com"));

    await ask("en");
    await ask("de");
    await boss.api.updateMe({ body: { language: "de" } });
    await ask("en");
    expect(mails.map((m) => m.subject)).toEqual([
      "Reset your Tapes password",
      "Neues Passwort für Tapes",
      "Neues Passwort für Tapes",
    ]);
    expect((await boss.api.getMe()).language).toBe("de");
    await boss.api.updateMe({ body: { language: null } });
    await expect(boss.api.updateMe({ body: { language: "xx" } })).rejects.toThrow();
  });
});
