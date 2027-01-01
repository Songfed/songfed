import { describe, expect, it } from "vitest";

import {
  addLanguage,
  currentLanguage,
  languageName,
  parseAcceptLanguage,
  pickLanguage,
  requestedLanguage,
  t,
  translator,
  withLanguage,
} from "../src/node.ts";

describe("choosing a language", () => {
  it("takes the first wanted language that there is", () => {
    const available = ["en", "hy", "pt-BR"];

    expect(pickLanguage(["fr", "hy-AM", "en"], available)).toBe("hy");
    expect(pickLanguage(["pt"], available)).toBe("pt-BR");
    expect(pickLanguage(["PT-br"], available)).toBe("pt-BR");
    expect(pickLanguage([null, undefined, "", "xx"], available)).toBeUndefined();
  });

  it("reads the browser's list in order of preference", () => {
    expect(parseAcceptLanguage("hy;q=0.8, en-US, *;q=0.1, ru;q=0")).toEqual(["en-US", "hy"]);
    expect(parseAcceptLanguage(null)).toEqual([]);
  });

  it("puts a visitor's choice before their browser, and knows when it has neither", () => {
    expect(requestedLanguage({ cookie: "a=1; lang=en", acceptLanguage: "xx" })).toBe("en");
    expect(requestedLanguage({ cookie: "lang=../../etc", acceptLanguage: "xx" })).toBeUndefined();
  });

  it("names languages in their own words", () => {
    expect(languageName("en")).toBe("English");
    expect(languageName("hy")).toBe("Հայերեն");
  });
});

describe("texts", () => {
  addLanguage("ru", {
    errors: {
      signIn: "Войдите.",
      usernameTaken: "",
      tooLong_one: "До {{count}} знака",
      tooLong_few: "До {{count}} знаков (few)",
      tooLong_many: "До {{count}} знаков",
    },
  });

  it("falls back to English for a missing or empty text", () => {
    expect(translator("ru")("errors.signIn")).toBe("Войдите.");
    expect(translator("ru")("errors.usernameTaken")).toBe("That username is taken.");
    expect(translator("ru")("errors.internal")).toMatch(/^Something went wrong/);
  });

  it("uses the plural forms of each language", () => {
    const say = (count: number) => translator("ru")("errors.tooLong", { count });

    expect([1, 3, 11].map(say)).toEqual(["До 1 знака", "До 3 знаков (few)", "До 11 знаков"]);
    expect(translator("en")("errors.tooLong", { count: 1 })).toBe("Use at most 1 character.");
  });

  it("never reads a value as part of the text", () => {
    const link = "$t(errors.signIn) {{server}} <b>";

    expect(translator("en")("emails.reset.subject", { server: link })).toContain(link);
  });

  it("keeps requests that run at the same time apart", async () => {
    const visit = (language: string) =>
      withLanguage(language, async () => {
        await new Promise((resolve) => setTimeout(resolve, 5));

        return [currentLanguage(), t("errors.signIn")];
      });

    expect(await Promise.all([visit("ru"), visit("en")])).toEqual([
      ["ru", "Войдите."],
      ["en", "Sign in to continue."],
    ]);
  });
});
