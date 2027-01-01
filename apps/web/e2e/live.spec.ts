/**
 * The same journey against a running server with the real API, instead of the mock:
 *   LIVE_URL=http://localhost:3000 pnpm test:e2e live
 * It creates two accounts, so point it at a test server without SMTP_URL.
 * LIVE_INSECURE=1 accepts a certificate made for testing.
 */
import { expect, type Page, test as base } from "@playwright/test";

import { open, player, position, wav } from "./fixtures";

const url = process.env.LIVE_URL;
const test = base.extend({ baseURL: async ({}, use) => use(url) });

test.skip(!url, "LIVE_URL is not set");
test.describe.configure({ timeout: 90_000 });

const id = Date.now().toString(36);
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function register(page: Page, name: string) {
  await open(page, "/register");
  await page.getByLabel("Username").fill(name);
  await page.getByLabel("Email").fill(`${name}@example.com`);
  await page.getByLabel("Password").fill("long-enough-pass");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL("/feed");
}

test("publish, listen, follow, like, comment, collect, delete", async ({ browser }) => {
  const problems: string[] = [];
  const person = async () => {
    const page = await (
      await browser.newContext({ baseURL: url, ignoreHTTPSErrors: !!process.env.LIVE_INSECURE })
    ).newPage();

    page.on("pageerror", (e) => problems.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") {
        problems.push(`${page.url()} ${m.text()}`);
      }
    });
    page.on("response", (r) => {
      if (r.status() >= 400) {
        problems.push(`${r.status()} ${r.request().method()} ${r.url()}`);
      }
    });

    return page;
  };
  const artist = await person();
  const fan = await person();

  await register(artist, `artist_${id}`);
  await register(fan, `fan_${id}`);
  const home = `/@artist_${id}`;

  await test.step("the artist sets up a profile", async () => {
    await open(artist, "/settings");
    await artist.getByLabel("Display name").fill("Live Artist");
    await artist.getByLabel("Bio").fill("First line\n\nSecond https://example.com");
    await artist.getByRole("button", { name: "Save profile" }).click();
    await expect(artist.locator(".toast")).toBeVisible();
    await artist
      .locator(".images input[type=file]")
      .first()
      .setInputFiles({ name: "a.png", mimeType: "image/png", buffer: png });
    await expect(artist.getByRole("button", { name: "Remove avatar" })).toBeVisible();
    await open(artist, home);
    await expect(artist.getByRole("heading", { level: 1, name: "Live Artist" })).toBeVisible();
  });

  await test.step("the fan follows", async () => {
    await open(fan, home);
    await fan.locator("main").getByRole("button", { name: "Follow Live Artist" }).first().click();
    await expect(
      fan
        .locator("main")
        .getByRole("button", { name: /^Following/ })
        .first(),
    ).toBeVisible();
  });

  await test.step("the artist publishes", async () => {
    await open(artist, "/upload");
    await artist
      .getByTestId("file")
      .setInputFiles({ name: "Live take.wav", mimeType: "audio/wav", buffer: wav(20) });
    await artist.getByLabel("Tags").fill(`live_${id} dub`);
    await artist.getByLabel("Genre").fill("Dub");
    await artist
      .locator(".track-form input[type=file]")
      .setInputFiles({ name: "a.png", mimeType: "image/png", buffer: png });
    await artist.getByRole("button", { name: "Publish" }).click();
    await expect(artist.getByRole("heading", { level: 1, name: "Live take" })).toBeVisible();
    await expect(artist.locator(".hero .wave-hit")).toBeVisible({ timeout: 40_000 });
  });
  const path = new URL(artist.url()).pathname;

  await test.step("the fan hears it from the feed", async () => {
    await open(fan, "/feed");
    await fan.getByRole("article").first().getByRole("button", { name: /^Play/ }).click();
    await expect.poll(() => position(fan)).toBeGreaterThan(0);
    await player(fan).getByRole("link", { name: "Live take" }).click();
    await expect(fan).toHaveURL(path);
    await expect.poll(() => position(fan), { timeout: 15_000 }).toBeGreaterThan(6);
  });

  await test.step("the fan likes, reposts and comments", async () => {
    const main = fan.locator("main");

    await main
      .getByRole("button", { name: /^Like, / })
      .first()
      .click();
    await main
      .getByRole("button", { name: /^Repost, / })
      .first()
      .click();
    await fan.getByLabel("Write a comment").fill("Lovely & <i>quiet</i>");
    await fan.getByRole("button", { name: "Comment", exact: true }).click();
    await expect(fan.locator(".comment", { hasText: "Lovely & <i>quiet</i>" })).toBeVisible();
    await fan.reload();
    await expect(main.getByRole("button", { name: "Like, 1" }).first()).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(main.getByRole("button", { name: "Repost, 1" }).first()).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(fan.locator(".comment")).toHaveCount(1);
  });

  await test.step("the fan makes a playlist", async () => {
    await fan.locator("main").getByRole("button", { name: "More" }).first().click();
    await fan.getByRole("menuitem", { name: "Add to playlist" }).click();
    await fan.getByLabel("New playlist").fill("Live finds");
    await fan.getByRole("button", { name: "Create and add" }).click();
    await open(fan, "/library/playlists");
    await fan.getByRole("link", { name: "Live finds" }).first().click();
    await expect(fan.locator(".line")).toHaveCount(1);

    for (const p of [
      "/library",
      "/library/likes",
      "/library/following",
      `/@fan_${id}`,
      `/@fan_${id}/reposts`,
      `/@fan_${id}/likes`,
      "/",
      "/search?q=live",
      `/tags/live_${id}`,
    ]) {
      await open(fan, p);
      await expect(fan.locator("main")).toContainText(
        p.includes("following") ? "Live Artist" : "Live take",
      );
    }
  });

  await test.step("the artist hears about it, replies and removes the track", async () => {
    await open(artist, "/");
    await artist.getByRole("link", { name: /^Notifications, \d+ unread/ }).click();

    for (const what of ["followed you", "liked", "reposted", "commented"]) {
      await expect(artist.locator("main")).toContainText(what);
    }

    await open(artist, path);
    await artist
      .locator(".comment")
      .getByRole("button", { name: /^Reply to/ })
      .click();
    await artist.locator(".is-reply input").fill("Thank you");
    await artist.getByRole("button", { name: "Reply", exact: true }).click();
    await expect(artist.locator(".replies .comment", { hasText: "Thank you" })).toBeVisible();
    await open(artist, `${path}/edit`);
    await artist.getByLabel("Title").fill("Live take, mastered");
    await artist.locator("main form").getByRole("button", { name: /Save/ }).click();
    await expect(
      artist.getByRole("heading", { level: 1, name: "Live take, mastered" }),
    ).toBeVisible();
    await artist.locator("main").getByRole("button", { name: "More" }).first().click();
    await artist.getByRole("menuitem", { name: "Delete" }).click();
    await artist.getByRole("button", { name: "Delete track" }).click();
    await expect(artist).toHaveURL(home);
  });
  expect(problems).toEqual([]);
});
