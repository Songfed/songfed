import AxeBuilder from "@axe-core/playwright";

import { expect, open, test } from "./fixtures";

test("every server has a privacy policy, in the menu and before signing up", async ({ page }) => {
  await open(page, "/");
  await page.getByRole("button", { name: "Theme" }).click();
  await page.getByRole("menuitem", { name: "Privacy policy" }).click();
  await expect(page).toHaveURL("/privacy");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacy policy");
  await expect(page.getByRole("heading", { name: "Cookies" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Terms" })).toHaveCount(0);

  await open(page, "/register");
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(page.locator("form").getByRole("link", { name: "privacy policy" })).toBeVisible();
  expect((await page.goto("/terms"))?.status()).toBe(404);
});

test("an admin publishes terms, and new people agree to them", async ({
  page,
  signIn,
  browser,
  baseURL,
}) => {
  const visitor = await browser.newPage({ baseURL });

  // Open before the terms exist, so this page doesn't know about them.
  await open(visitor, "/register");
  await signIn("ada");
  await open(page, "/admin/terms");
  const text = page.getByRole("textbox", { name: /^(Terms|Privacy policy)$/ });

  await expect(text).toHaveValue(/rules of The Loft/);
  await page.getByRole("button", { name: "Publish terms" }).click();
  await expect(page.getByRole("button", { name: "Save" })).toBeVisible();
  await page.getByRole("link", { name: "See the page" }).click();
  await expect(page).toHaveURL("/terms");
  await expect(page.getByText("Last changed on")).toBeVisible();

  await visitor.getByLabel("Username").fill("newcomer");
  await visitor.getByLabel("Email").fill("newcomer@mail.example");
  await visitor.getByLabel("Password").fill("long-enough-password");
  await visitor.getByRole("button", { name: "Create account" }).click();
  const agree = visitor.getByRole("checkbox", { name: /I agree to the terms/ });

  await expect(agree).toBeVisible();
  await expect(visitor.getByText("Agree to the terms to create an account.")).toBeVisible();
  await expect(visitor.getByLabel("Username")).toHaveValue("newcomer");
  await agree.check();
  await visitor.getByRole("button", { name: "Create account" }).click();
  await expect(visitor.getByRole("button", { name: "Your account" })).toBeVisible();
  await visitor.close();
});

test("an admin changes the privacy policy and goes back to the standard one", async ({
  page,
  signIn,
}) => {
  await signIn("ada");
  await open(page, "/admin/privacy");
  const text = page.getByRole("textbox", { name: /^(Terms|Privacy policy)$/ });

  await text.fill("We keep nothing.");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Visitors see your own text.")).toBeVisible();
  await page.getByRole("button", { name: "Use the standard text" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Use the standard text" }).click();
  await expect(text).toHaveValue(/Only those it needs/);
  await expect(page.getByText("Visitors see this standard text now.")).toBeVisible();
});

test("the pages with terms are accessible in both themes and fit a phone", async ({
  page,
  signIn,
}) => {
  await signIn("ada");
  await open(page, "/admin/terms");
  await page.getByRole("button", { name: "Publish terms" }).click();
  await expect(page.getByRole("button", { name: "Save" })).toBeVisible();
  await page.context().clearCookies();

  for (const path of ["/terms", "/privacy", "/register"]) {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.setViewportSize({ width: 320, height: 700 });
      await open(page, path);
      const { violations } = await new AxeBuilder({ page }).analyze();

      expect(violations.map((v) => `${path} ${colorScheme} ${v.id}`)).toEqual([]);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      ).toBeLessThanOrEqual(0);
    }
  }
});
