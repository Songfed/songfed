import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import { expect, open, test } from "./fixtures";

const TRACK = "/@mara/stairwell-hymn";
const PLAYLIST = "/@mara/sets/songs-with-doors-in-them";

interface Answer {
  title: string;
  height: number;
  width: number;
  html: string;
}
const ask = (page: Page, web: string, query: Record<string, string>) =>
  page.request.get(`/oembed?${new URLSearchParams({ url: web + TRACK, ...query })}`);
const codeFor = async (page: Page, web: string, path: string) =>
  ((await (await ask(page, web, { url: web + path })).json()) as Answer).html;

/** A page on another website. */
async function blog(page: Page, html: string) {
  const server = createServer((_, response) =>
    response
      .setHeader("content-type", "text/html")
      .end(`<!doctype html><title>Blog</title>${html}`),
  ).listen(0, "127.0.0.1");

  await once(server, "listening");
  page.once("close", () => server.close());
  // The servers under test are on 127.0.0.1, so to browsers this name is another site.
  await page.goto(`http://localhost:${(server.address() as AddressInfo).port}/`);
}
const frame = (page: Page, n = 0) => page.frameLocator("iframe").nth(n);
const playing = (page: Page, n = 0) =>
  frame(page, n)
    .locator(".embed-head")
    .getByRole("button", { name: /^Pause/ });
const start = (page: Page, n = 0) =>
  frame(page, n).locator(".embed-head").getByRole("button", { name: /^Play/ }).click();
const moment = (page: Page, n = 0) =>
  frame(page, n).getByRole("slider").getAttribute("aria-valuenow").then(Number);

test("another website plays a track, and its links open here", async ({ page, servers }) => {
  await blog(page, await codeFor(page, servers.web, TRACK));
  await start(page);
  await expect(playing(page)).toBeVisible();
  await expect.poll(() => moment(page)).toBeGreaterThan(0);
  const [opened] = await Promise.all([
    page.waitForEvent("popup"),
    frame(page).getByRole("link", { name: "Stairwell Hymn" }).click(),
  ]);

  await expect(opened).toHaveURL(servers.web + TRACK);
});

test("an embedded playlist moves on, and one player at a time makes a sound", async ({
  page,
  servers,
}) => {
  const [list, track] = await Promise.all(
    [PLAYLIST, TRACK].map((path) => codeFor(page, servers.web, path)),
  );

  await blog(page, list! + track!);
  const rows = frame(page).locator(".embed-list button");

  await rows.nth(1).click();
  await expect(rows.nth(1)).toHaveAttribute("aria-pressed", "true");
  await expect(playing(page)).toBeVisible();
  await start(page, 1);
  await expect(playing(page, 1)).toBeVisible();
  await expect(playing(page)).toBeHidden();
});

test("it also plays where a website takes the frame's origin away, as WordPress does", async ({
  page,
  servers,
}) => {
  const code = await codeFor(page, servers.web, TRACK);

  await blog(page, code.replace("<iframe", '<iframe sandbox="allow-scripts"'));
  await start(page);
  await expect.poll(() => moment(page)).toBeGreaterThan(0);
});

test("only the player may be shown on other websites", async ({ page }) => {
  const policy = async (path: string) =>
    (await page.request.get(path)).headers()["content-security-policy"];
  const track = await (await page.request.get("/api/v1/users/mara/tracks/stairwell-hymn")).json();

  expect(await policy(`/embed/tracks/${track.id}`)).toContain("frame-ancestors *");

  for (const path of [
    "/",
    TRACK,
    PLAYLIST,
    "/login",
    "/embed",
    "/embed/x/y",
    "/embed/tracks/x/y",
  ]) {
    expect(await policy(path), path).toContain("frame-ancestors 'none'");
  }
});

test("a private track has no player, not even for its owner", async ({ page, signIn }) => {
  await signIn("mara");
  const track = await (await page.request.get("/api/v1/users/mara/tracks/stairwell-hymn")).json();
  const show = () => page.goto(`/embed/tracks/${track.id}`);

  expect((await show())!.status()).toBe(200);
  await page.request.patch(`/api/v1/tracks/${track.id}`, { data: { visibility: "private" } });
  expect((await show())!.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "This is no longer available." })).toBeVisible();
  await open(page, TRACK);
  await expect(page.locator('link[type="application/json+oembed"]')).toHaveCount(0);
  await page.getByRole("button", { name: "More", exact: true }).first().click();
  await expect(page.getByRole("menuitem", { name: "Delete" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Embed" })).toHaveCount(0);
});

test("oEmbed answers for pages of this server only, and keeps to the room it gets", async ({
  page,
  servers,
}) => {
  await open(page, TRACK);
  const link = page.locator('link[type="application/json+oembed"]');
  const found = await page.request.get((await link.getAttribute("href"))!);

  expect(found.headers()["access-control-allow-origin"]).toBe("*");
  expect(await found.json()).toMatchObject({
    type: "rich",
    version: "1.0",
    title: "Stairwell Hymn",
    author_url: `${servers.web}/@mara`,
    height: 166,
  });
  const small = (await (
    await ask(page, servers.web, { maxwidth: "300", maxheight: "100" })
  ).json()) as Answer;

  expect(small).toMatchObject({ width: 300, height: 100 });
  expect(small.html).toContain('height="100"');

  for (const url of [
    "",
    "x",
    "https://elsewhere.example/@mara/stairwell-hymn",
    `${servers.web}/@mara`,
    `${servers.web}/@mara/none`,
    `${servers.web}/@%E0%A4%A/x`,
  ]) {
    expect((await ask(page, servers.web, { url })).status(), url).toBe(404);
  }

  expect((await ask(page, servers.web, { format: "xml" })).status()).toBe(501);
});

for (const [path, name] of [
  [TRACK, "Stairwell Hymn"],
  [PLAYLIST, "Songs with Doors in Them"],
] as const) {
  test(`${path}: the menu gives the code, with a preview`, async ({ page, servers }) => {
    await open(page, path);
    await page.locator(".track-bar").getByRole("button", { name: "More", exact: true }).click();
    await page.getByRole("menuitem", { name: "Embed" }).click();
    const dialog = page.getByRole("dialog", { name: "Show this on your website" });

    await expect(frame(page).getByRole("heading", { level: 1 })).toHaveText(new RegExp(name, "i"));
    const code = dialog.getByLabel("Code", { exact: true });

    await expect(code).toHaveValue(new RegExp(`^<iframe title=".+" src="${servers.web}/embed/`));
    await dialog.getByLabel("Colors").selectOption("dark");
    await expect(code).toHaveValue(/\?theme=dark"/);
    await expect(frame(page).locator("html")).toHaveAttribute("data-theme", "dark");
    const { violations } = await new AxeBuilder({ page }).analyze();

    expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([]);
  });
}

test("the player is accessible, fits small places and leaves the visitor's own queue alone", async ({
  page,
}) => {
  await open(page, TRACK);
  const before = await page.evaluate(() => localStorage.getItem("player"));

  for (const path of [TRACK, PLAYLIST]) {
    const { href } = await page.request
      .get(`/oembed?${new URLSearchParams({ url: new URL(path, page.url()).href })}`)
      .then(async (r) => ({ href: /src="([^"]+)/.exec(((await r.json()) as Answer).html)![1]! }));

    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await open(page, href);
      const { violations } = await new AxeBuilder({ page }).analyze();

      expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([]);
    }

    for (const width of [240, 320, 480, 1200]) {
      await page.setViewportSize({ width, height: 166 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      ).toBeLessThanOrEqual(0);
    }

    await page.getByRole("button", { name: /^Play/ }).first().click();
    await expect(page.getByRole("button", { name: /^Pause/ }).first()).toBeVisible();
  }

  expect(await page.evaluate(() => localStorage.getItem("player"))).toBe(before);
});
