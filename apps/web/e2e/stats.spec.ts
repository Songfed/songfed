import { expect, open, test } from "./fixtures";

test("an artist reads plays per day and opens one track", async ({ page, signIn }) => {
  await signIn("mara");
  await open(page, "/");
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Statistics" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Statistics" })).toBeVisible();

  const ranges = page.getByRole("navigation", { name: "Time shown" });

  await expect(ranges.getByRole("link", { name: "30 days" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await ranges.getByRole("link", { name: "7 days" }).click();
  await expect(page).toHaveURL(/days=7/);

  // The column under the pointer, the keyboard and the table agree.
  const chart = page.getByRole("slider", { name: "Plays over time" });

  await expect(chart.locator("> span")).toHaveCount(7);
  await page.getByText("Show as a table").click();
  const newest = page.getByRole("region", { name: "Show as a table" }).getByRole("cell").first();
  const plays = await newest.innerText();
  const box = (await chart.boundingBox())!;

  await page.mouse.move(box.x + box.width - 5, box.y + 50);
  await expect(chart.locator(".plays-tip")).toContainText(`${plays} play`);
  await page.mouse.move(0, 0);
  await expect(chart.locator(".plays-tip")).toHaveCount(0);
  const today = await chart.getAttribute("aria-valuetext");

  await chart.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(chart).not.toHaveAttribute("aria-valuetext", today!);
  await expect(chart.locator(".plays-tip")).toBeVisible();

  const tracks = page.getByRole("table").last();
  const title = await tracks.locator(".top-track > span:not(.artwork)").first().innerText();

  await tracks.getByRole("link").first().click();
  await expect(page.getByRole("heading", { level: 2, name: title })).toBeVisible();
  await expect(page).toHaveURL(/days=7&track=/);
  await expect(page).toHaveTitle(new RegExp(`^Statistics of ${title}`));
  await expect(page.getByRole("term").filter({ hasText: "Likes" })).toBeVisible();
  await page.getByRole("link", { name: "All tracks" }).click();
  await expect(page.getByRole("heading", { name: "Most played" })).toBeVisible();
});

test("the longest range says since when plays are counted", async ({ page, signIn }) => {
  await signIn("mara");
  await open(page, "/stats?days=364");
  await expect(page.getByText(/Plays are counted by day since/)).toBeVisible();
  await expect(page.locator(".plays-columns > .is-unknown").first()).toBeAttached();
});

test("the menu of your own track leads to its statistics", async ({ page, signIn }) => {
  await signIn("mara");
  await open(page, "/@mara/stairwell-hymn");
  await page.getByRole("button", { name: "More", exact: true }).first().click();
  await page.getByRole("menuitem", { name: "Statistics" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Stairwell Hymn" })).toBeVisible();
});

test("statistics are private, and other people's tracks have none", async ({ page, signIn }) => {
  await open(page, "/stats?days=7");
  await expect(page).toHaveURL(/\/login\?next=%2Fstats%3Fdays%3D7/);
  await signIn("listener");
  await open(page, "/@mara/stairwell-hymn");
  await page.getByRole("button", { name: "More", exact: true }).first().click();
  await expect(page.getByRole("menuitem", { name: "Report" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Statistics" })).toHaveCount(0);
  await open(page, "/stats");
  await expect(page.getByRole("heading", { level: 1, name: "No statistics yet" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Upload" })).toBeVisible();
});

test("the chart shows in high contrast, and lets go after scrolling over it", async ({
  page,
  signIn,
}) => {
  await signIn("mara");
  await page.emulateMedia({ forcedColors: "active" });
  await open(page, "/stats");
  const chart = page.getByRole("slider");
  const colors = await chart
    .locator("i")
    .first()
    .evaluate((column) => [
      getComputedStyle(column).backgroundColor,
      getComputedStyle(document.body).backgroundColor,
    ]);

  expect(colors[0]).not.toBe(colors[1]);

  const touch = { pointerType: "touch", clientX: 600, clientY: 300 };

  await chart.dispatchEvent("pointerdown", touch);
  await expect(chart.locator(".plays-tip")).toBeVisible();
  await chart.dispatchEvent("pointercancel", touch);
  await expect(chart.locator(".plays-tip")).toHaveCount(0);
});

test("an address with something else than a track is not found", async ({ page, signIn }) => {
  await signIn("mara");
  expect((await page.goto("/stats?track=nope"))?.status()).toBe(404);
});
