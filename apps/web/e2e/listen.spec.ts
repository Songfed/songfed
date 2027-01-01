import { expect, open, player, position, test } from "./fixtures";

test("music keeps playing while moving between pages", async ({ page }) => {
  await open(page, "/@mara/stairwell-hymn");
  await page.locator(".hero").getByRole("button", { name: /^Play/ }).click();
  await expect(player(page).getByText("Stairwell Hymn")).toBeVisible();
  await expect.poll(() => position(page)).toBeGreaterThan(0);
  await page.getByRole("link", { name: "Home", exact: true }).first().click();
  await expect(page).toHaveURL("/");
  const at = await position(page);

  await expect.poll(() => position(page)).toBeGreaterThan(at);
  await expect(player(page).getByRole("button", { name: /^Pause/ })).toBeVisible();
});

test("a click on the waveform starts there, and a reload keeps the place", async ({ page }) => {
  await open(page, "/@mara/stairwell-hymn");
  const wave = page.locator(".hero .wave-hit");
  const box = (await wave.boundingBox())!;

  await wave.click({ position: { x: box.width / 2, y: 40 } });
  await expect.poll(() => position(page)).toBeGreaterThan(70);
  await player(page)
    .getByRole("button", { name: /^Pause/ })
    .click();
  const at = await position(page);

  await page.reload();
  await expect.poll(() => position(page)).toBeGreaterThanOrEqual(at - 1);
  await expect(player(page).getByRole("button", { name: /^Play/ })).toBeVisible();
});

test("a link to a moment waits there, and plays from there", async ({ page }) => {
  await open(page, "/@mara/stairwell-hymn#t=72");
  await expect(player(page).getByText("Stairwell Hymn")).toBeVisible();
  await expect(player(page).getByRole("button", { name: /^Play/ })).toBeVisible();
  expect(await position(page)).toBe(72);
  await page.locator(".hero").getByRole("button", { name: /^Play/ }).click();
  await expect.poll(() => position(page)).toBeGreaterThan(73);
  expect(await position(page)).toBeLessThan(90);
});

test("next follows the list on the page and the queue can be edited", async ({ page, signIn }) => {
  await signIn("listener");
  await open(page, "/@mara/sets/songs-with-doors-in-them");
  await page.locator(".hero").getByRole("button", { name: /^Play/ }).click();
  await player(page).getByRole("button", { name: "Next track" }).click();
  await expect(player(page).getByRole("link", { name: "Radiator, Slowed" })).toBeVisible();
  await player(page).getByRole("button", { name: /queue/i }).click();
  const queue = page.getByRole("dialog", { name: "Queue" });

  await expect(queue.getByRole("listitem")).toHaveCount(4);
  await queue.getByRole("button", { name: "Remove Window Study No. 3" }).click();
  await expect(queue.getByRole("listitem")).toHaveCount(3);
  await queue.press("Escape");
  await expect(queue).toBeHidden();
});

test("keyboard: play, seek, mute", async ({ page }) => {
  await open(page, "/@mara/stairwell-hymn");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: /skip/i })).toBeFocused();
  const wave = page.locator(".hero .wave-hit");

  await wave.focus();
  await wave.press("Enter");
  await expect(player(page).getByRole("button", { name: /^Pause/ })).toBeVisible();
  await wave.press("PageUp");
  await expect.poll(() => position(page)).toBeGreaterThanOrEqual(29);
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.keyboard.press("m");
  await expect(player(page).getByRole("button", { name: "Unmute" })).toBeVisible();
  await page.keyboard.press("Space");
  await expect(player(page).getByRole("button", { name: /^Play/ })).toBeVisible();
});

test("a dead stream says which server failed", async ({ page }) => {
  await page.route("**/media/**", (r) =>
    /audio|stream/.test(r.request().url()) || r.request().resourceType() === "media"
      ? r.abort()
      : r.continue(),
  );
  await open(page, "/@mara/stairwell-hymn");
  await page.locator(".hero").getByRole("button", { name: /^Play/ }).click();
  await expect(player(page).getByRole("alert")).toBeVisible();
});

test("pages work without JavaScript and carry share data", async ({ browser, servers }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL: servers.web });
  const page = await context.newPage();

  await page.goto("/@mara/stairwell-hymn");
  await expect(page.getByRole("heading", { level: 1, name: "Stairwell Hymn" })).toBeVisible();
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    /Stairwell Hymn/,
  );
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /^http/);
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
  const ld = await page.locator('script[type="application/ld+json"]').first().textContent();

  expect(JSON.parse(ld!)).toBeTruthy();
  await context.close();
});

test("missing pages answer 404 and stay useful", async ({ page }) => {
  const r = await page.goto("/@nobody");

  expect(r!.status()).toBe(404);
  await expect(page.getByRole("link", { name: "Go to the home page" })).toBeVisible();
});

test("search finds things, hashtags lead to tags, and remote handles can be fetched", async ({
  page,
  signIn,
}) => {
  await signIn("listener");
  await open(page, "/");
  await page.getByRole("searchbox", { name: "Search", exact: true }).fill("dub");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: 'Results for "dub"' })).toBeVisible();
  await page.getByRole("link", { name: "Tracks", exact: true }).click();
  await expect(page.getByRole("article").first()).toBeVisible();
  await page.goto("/search?q=%23ambient");
  await expect(page).toHaveURL("/tags/ambient");
  await open(page, `/search?q=${encodeURIComponent("@pilot@tapegarden.example")}`);
  await page.locator(".remote").getByRole("button").click();
  await expect(page).toHaveURL("/@pilot@tapegarden.example");
});

test("someone this server hasn't seen is looked up without another click", async ({
  page,
  signIn,
}) => {
  await signIn("listener");
  let asked = 0;

  await page.route("**/api/v1/resolve?**", async (route) => {
    asked++;

    if (route.request().url().includes("nobody")) {
      return route.fallback();
    }

    const q = encodeURIComponent("pilot@tapegarden.example");
    const url = new URL(`/api/v1/resolve?q=${q}`, route.request().url());

    return route.fulfill({ response: await route.fetch({ url: url.href }) });
  });
  await open(page, "/");
  const search = page.getByRole("searchbox", { name: "Search", exact: true });

  await search.fill("sets@video.example");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/@pilot@tapegarden.example");
  expect(asked).toBe(1);
  // Back leads to the page before the search, not into the lookup again.
  await page.goBack();
  await expect(page).toHaveURL("/");

  await search.fill("nobody@video.example");
  await page.keyboard.press("Enter");
  const remote = page.locator(".remote");

  await expect(remote.getByRole("alert")).toContainText("video.example");
  await expect(remote.getByRole("button", { name: "Try again" })).toBeEnabled();
});

test("the theme can be chosen and is remembered", async ({ page }) => {
  await open(page, "/");
  const theme = () => page.getByRole("button", { name: "Theme" }).click();
  const choice = (name: string) =>
    page.getByRole("group", { name: "Theme" }).getByRole("menuitemradio", { name });
  const html = page.locator("html");

  await theme();
  await expect(choice("Same as device")).toHaveAttribute("aria-checked", "true");
  await choice("Dark").click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  // The menu stays open, to compare.
  await choice("Light").click();
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await theme();
  await expect(choice("Dark")).toHaveAttribute("aria-checked", "true");
});

test("the account menu marks the page you are on", async ({ page, signIn }) => {
  await signIn("ada");
  const button = page.getByRole("button", { name: "Your account" });
  const current = page.locator('.menu-item[aria-current="page"]');
  const own = (await (await page.request.get("/api/v1/me")).json()).path as string;

  for (const [path, name, marked] of [
    ["/settings", "Settings", true],
    ["/settings/privacy", "Settings", true],
    ["/admin/logo", "Server settings", true],
    ["/moderation", "Moderation", true],
    ["/library/likes", "Likes", false],
    [own, "Profile", true],
    [`${own}/reposts`, "Profile", true],
  ] as const) {
    await open(page, path);
    await expect(button).toHaveClass(marked ? /is-current/ : /^me-btn\s*$/);
    await button.click();
    await expect(current).toHaveText(name);
    await expect(current).toBeFocused();
  }

  await open(page, "/feed");
  await button.click();
  await expect(current).toHaveCount(0);
});

test("the home page shows every row, also when tracks repeat", async ({ page }) => {
  await open(page, "/");

  for (const name of ["Trending this month", "New from every server", "New on The Loft"]) {
    await expect(page.getByRole("heading", { name })).toBeVisible();
  }

  await expect(
    page.locator(".shelf h2, .shelf-head h2").filter({ hasText: "#" }).first(),
  ).toBeVisible();
});
