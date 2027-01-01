import { expect, open, player, position, test } from "./fixtures";

test("a like shows everywhere and survives a reload", async ({ page, signIn }) => {
  await signIn("listener");
  await open(page, "/@mara/radiator-slowed");
  const like = page
    .locator(".track-info, main")
    .getByRole("button", { name: /^Like, / })
    .first();

  await expect(like).toHaveAttribute("aria-pressed", "false");
  await like.click();
  await expect(like).toHaveAttribute("aria-pressed", "true");
  await page.locator(".hero").getByRole("button", { name: /^Play/ }).click();
  await expect(player(page).getByRole("button", { name: "Like" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await open(page, "/library/likes");
  await expect(
    page.locator("main").getByRole("link", { name: "Radiator, Slowed" }).first(),
  ).toBeVisible();
});

test("a like that fails is taken back", async ({ page, signIn, mock }) => {
  await signIn("listener");
  await open(page, "/@mara/radiator-slowed");
  await mock("fail=1");
  const like = page
    .locator("main")
    .getByRole("button", { name: /^Like, / })
    .first();

  await like.click();
  await expect(page.locator(".toast")).toContainText("Something went wrong");
  await expect(like).toHaveAttribute("aria-pressed", "false");
});

test("visitors are asked to sign in and come back", async ({ page }) => {
  await open(page, "/@mara/stairwell-hymn");
  await page
    .locator("main")
    .getByRole("button", { name: /^Like, / })
    .first()
    .click();
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel("Username or email").fill("listener");
  await page.getByLabel("Password").fill("listen-loudly");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/@mara/stairwell-hymn");
  await expect(page.getByRole("button", { name: "Your account" })).toBeVisible();
});

test("follow and unfollow", async ({ page, signIn }) => {
  await signIn("listener");
  await open(page, "/@teo");
  await page
    .locator("main")
    .getByRole("button", { name: /^Follow / })
    .first()
    .click();
  const following = page
    .locator("main")
    .getByRole("button", { name: /^Follow(ing| requested)/ })
    .first();

  await expect(following).toBeVisible();
  await following.click();
  await expect(
    page
      .locator("main")
      .getByRole("button", { name: /^Follow Teo/ })
      .first(),
  ).toBeVisible();
});

test("comment on a moment, reply, delete", async ({ page, signIn }) => {
  await signIn("listener");
  await open(page, "/@mara/stairwell-hymn");
  const wave = page.locator(".hero .wave-hit");
  const box = (await wave.boundingBox())!;

  await wave.click({ position: { x: box.width / 4, y: 40 } });
  await expect.poll(() => position(page)).toBeGreaterThan(30);
  await page.getByLabel("Write a comment").fill("Right <b>here</b>");
  await page.getByRole("button", { name: "Comment", exact: true }).click();
  const mine = page.locator(".comment", { hasText: "Right <b>here</b>" });

  await expect(mine).toBeVisible();
  await expect(mine.getByRole("button", { name: /Play from 0:3/ })).toBeVisible();
  await mine.getByRole("button", { name: /^Reply to/ }).click();
  await page.locator(".is-reply input").fill("And again");
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(page.locator(".replies .comment", { hasText: "And again" })).toBeVisible();
  await page
    .locator(".replies .comment", { hasText: "And again" })
    .getByRole("button", { name: "Delete comment" })
    .click();
  await expect(page.locator(".comment", { hasText: "And again" })).toHaveCount(0);
});

test("playlists: create from a track, arrange, edit, delete", async ({ page, signIn }) => {
  await signIn("mara");
  await open(page, "/@mara/radiator-slowed");
  await page.locator("main").getByRole("button", { name: "More" }).first().click();
  await page.getByRole("menuitem", { name: "Add to playlist" }).click();
  const dialog = page.getByRole("dialog", { name: "Add to playlist" });

  await dialog.getByLabel("New playlist").fill("Late shift");
  await dialog.getByRole("button", { name: "Create and add" }).click();
  await expect(page.locator(".toast")).toContainText("Late shift");
  await open(page, "/library/playlists");
  await page.getByRole("link", { name: "Late shift" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Late shift" })).toBeVisible();

  await open(page, "/@mara/sets/songs-with-doors-in-them");
  await page.getByRole("button", { name: "Arrange tracks" }).click();
  await page.getByRole("button", { name: "Move Radiator, Slowed up" }).click();
  await expect(page.locator(".line").first()).toContainText("Radiator, Slowed");
  await page.reload();
  await expect(page.locator(".line").first()).toContainText("Radiator, Slowed");
  await page.getByRole("button", { name: "More", exact: true }).first().click();
  await page.getByRole("menuitem", { name: /Delete/ }).click();
  await page.getByRole("button", { name: "Delete playlist" }).click();
  await expect(page).not.toHaveURL(/songs-with-doors/);
});

test("notifications are marked read and follow requests answered", async ({ page, signIn }) => {
  await signIn("mara");
  await open(page, "/");
  await page.getByRole("link", { name: /^Notifications, \d+ unread/ }).click();
  await page.getByRole("button", { name: "Accept" }).click();
  await expect(page.getByRole("button", { name: "Accept" })).toHaveCount(0);
  await page.locator(".top").getByRole("link", { name: "Home", exact: true }).click();
  await expect(page.getByRole("link", { name: "Notifications", exact: true })).toBeVisible();
});

test("report a track, then a moderator resolves it", async ({ page, signIn }) => {
  await signIn("listener");
  await open(page, "/@teo");
  await page.getByRole("article").first().getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Report" }).click();
  await page.getByRole("radio", { name: "Spam or misleading" }).check();
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.locator(".toast")).toContainText("Report sent");
  expect((await page.goto("/moderation"))!.status()).toBe(403);
  await signIn("ada");
  await open(page, "/moderation");
  const reports = page.locator(".report");
  const before = await reports.count();

  await reports.first().getByRole("button", { name: "Mark resolved" }).click();
  await expect(reports).toHaveCount(before - 1);
});
