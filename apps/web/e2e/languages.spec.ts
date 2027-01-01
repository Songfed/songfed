import type { Page } from "@playwright/test";

import { expect, open, test } from "./fixtures";

/** Needs the pretend language in the build: `pnpm --filter @app/web test:languages`. */
const language = (page: Page) => page.locator("html").getAttribute("lang");
const pretend = "en-XA";

test.skip(!process.env.TEST_LANGUAGES, "built without a second language");

test.describe("a browser that asks for the language", () => {
  test.use({ locale: pretend });
  test("gets it, from the first byte on", async ({ page, request }) => {
    const html = await (
      await request.get("/login", { headers: { "accept-language": `${pretend},en;q=0.5` } })
    ).text();

    expect(html).toContain(`<html lang="${pretend}"`);
    expect(html).toContain("Šígñ íñ");
    await open(page, "/login");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Šígñ íñ");
  });
});

test.describe("a browser with another language", () => {
  test.use({ locale: "de" });

  test("a member picks a language, and it stays", async ({ page, signIn }) => {
    await signIn("mara");
    await open(page, "/settings/language");
    await page.getByLabel("Language", { exact: true }).selectOption(pretend);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Šéttíñgš");
    expect(await language(page)).toBe(pretend);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Šéttíñgš");
    await page.locator("main select").selectOption("en");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Settings");
  });

  test("gets the main language that the admin chose", async ({
    page,
    signIn,
    browser,
    baseURL,
  }) => {
    await signIn("ada");
    await open(page, "/admin");
    await page.getByLabel("Main language").selectOption(pretend);
    await page.getByRole("button", { name: "Save" }).click();
    const visitor = await browser.newPage({ locale: "de", baseURL });

    await expect(async () => {
      await visitor.goto("/login");
      expect(await language(visitor)).toBe(pretend);
    }).toPass({ timeout: 20_000 });
    await visitor.close();
  });
});
