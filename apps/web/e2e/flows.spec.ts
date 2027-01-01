import { expect, open, player, position, test, wav } from "./fixtures";

const file = (name: string) => ({ name, mimeType: "audio/wav", buffer: wav() });

test("tracks without artwork get their own cover, the same one everywhere", async ({
  page,
  mock,
}) => {
  await mock("bare=1");
  await open(page, "/@mara/stairwell-hymn");
  const cover = page.locator(".hero-art .is-drawn");

  await expect(cover).toBeVisible();
  const shape = await cover.locator("path").getAttribute("d");

  await expect(page.locator(".hero-bg.is-drawn")).toBeAttached();
  await open(page, "/@mara/tracks");
  const post = page.getByRole("article", { name: /^Stairwell Hymn/ });

  expect(await post.locator(".is-drawn path").getAttribute("d")).toBe(shape);
  await open(page, "/@mara/sets");
  await expect(page.locator(".card .is-set > .artwork")).toHaveCount(4);
  expect(await page.locator(".card .is-set path").first().getAttribute("d")).toBe(shape);
});

test("publishing after a failed upload tries it again", async ({ page, signIn, mock }) => {
  await signIn("mara");
  await open(page, "/upload");
  await mock("fail=1");
  await page.getByTestId("file").setInputFiles(file("second try.wav"));
  await expect(page.locator(".upload-status.is-error")).toBeVisible();
  await mock("fail=1");
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.locator("form").getByRole("alert")).toBeVisible();
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page).toHaveURL(/\/@mara\/second-try/);
  await expect(page.locator(".published")).toContainText("Your track is on its way");
  await expect(page.locator(".published")).toContainText("Your track is live", { timeout: 15_000 });
  await expect(page.locator(".published").getByRole("link", { name: "Add artwork" })).toBeVisible();
  await page.reload();
  await expect(page.locator(".hero")).toBeVisible();
  await expect(page.locator(".published")).toHaveCount(0);
});

test("a file that can't be read leaves only a way to start over", async ({ page, signIn }) => {
  await signIn("mara");
  await open(page, "/upload");
  await page.getByTestId("file").setInputFiles(file("broken.wav"));
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.locator(".processing.is-failed")).toBeVisible({ timeout: 15_000 });
  await expect(
    page.locator(".track-bar").getByRole("link", { name: "Upload another file" }),
  ).toBeVisible();
  await expect(page.locator("main").getByRole("button", { name: /^Like/ })).toHaveCount(0);
  await page.locator(".track-bar").getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete track" }).click();
  await expect(page).toHaveURL("/@mara");
});

test("offline: the page says so, the music goes on, and it recovers by itself", async ({
  page,
  context,
}) => {
  await open(page, "/@mara/stairwell-hymn");
  await page.waitForFunction(
    () => document.querySelectorAll('link[rel="modulepreload"]').length > 40,
  );
  await page.waitForLoadState("networkidle");
  await page.locator(".hero").getByRole("button", { name: /^Play/ }).click();
  await expect.poll(() => position(page)).toBeGreaterThan(0);
  await page.evaluate(() => Object.assign(window, { sameVisit: true }));
  await context.setOffline(true);
  await page.locator(".top").getByRole("link", { name: "The Loft home" }).click();
  await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();
  const at = await position(page);

  await expect.poll(() => position(page)).toBeGreaterThan(at);
  await context.setOffline(false);
  await expect(page.getByRole("heading", { name: "Trending this month" })).toBeVisible();
  expect(await page.evaluate(() => "sameVisit" in window)).toBe(true);
});

test("moderation: deleting asks first, and a suspension can be lifted", async ({
  page,
  signIn,
}) => {
  await signIn("ada");
  await open(page, "/moderation");
  const report = page.locator(".report").first();

  await report.getByRole("button", { name: "Delete track" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Keep track" }).click();
  await expect(report).toBeVisible();
  await report.getByRole("button", { name: "Suspend account" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Suspend", exact: true }).click();
  await expect(
    page
      .locator(".blocks")
      .first()
      .getByRole("button", { name: /^Lift the suspension/ }),
  ).toBeVisible();
  await report.getByRole("button", { name: /^Lift the suspension/ }).click();
  await expect(page.getByText("Nobody is suspended.")).toBeVisible();
  await expect(report.getByRole("button", { name: "Suspend account" })).toBeVisible();
});

test("unsaved changes are not lost by accident", async ({ page, signIn }) => {
  await signIn("mara");
  await open(page, "/@mara/stairwell-hymn/edit");
  await page.getByRole("link", { name: "Cancel" }).click();
  await expect(page).toHaveURL("/@mara/stairwell-hymn");
  await open(page, "/@mara/stairwell-hymn/edit");
  await page.getByLabel("Title").fill("Something else");
  await page.getByRole("link", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Keep editing" }).click();
  await expect(page.getByLabel("Title")).toHaveValue("Something else");
  await page.getByRole("button", { name: "Remove artwork" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Something else" })).toBeVisible();
  await expect(page.locator(".hero-art .is-drawn")).toBeVisible();

  await open(page, "/settings");
  await page.getByRole("button", { name: "Add link" }).click();
  await page.locator(".top").getByRole("link", { name: "Home", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Keep editing" }).click();
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.locator(".toast")).toBeVisible();
  await page.locator(".top").getByRole("link", { name: "Home", exact: true }).click();
  await expect(page).toHaveURL("/");
});

test("what someone wanted to do happens after they sign in", async ({ page }) => {
  await open(page, "/@mara/stairwell-hymn");
  await page
    .locator(".track-bar")
    .getByRole("button", { name: /^Like, 1,/ })
    .click();
  await expect(page.locator(".intent")).toContainText('Sign in to like "Stairwell Hymn"');
  await page.getByLabel("Username or email").fill("ada");
  await page.getByLabel("Password").fill("listen-loudly");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/@mara/stairwell-hymn");
  await expect(page.locator(".track-bar").getByRole("button", { name: /^Like,/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("following somebody fills an empty feed", async ({ page, signIn }) => {
  await signIn("ada");
  await open(page, "/feed");
  await expect(page.getByRole("heading", { name: "Your feed is quiet" })).toBeVisible();
  await page
    .locator(".side")
    .getByRole("button", { name: /^Follow Mara/ })
    .click();
  await expect(page.getByRole("article").first()).toBeVisible();
});

test("each track appears once in the feed, with everybody who reposted it", async ({
  page,
  signIn,
}) => {
  await signIn("listener");
  await open(page, "/feed");
  const names = await page
    .getByRole("article")
    .evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));

  expect(new Set(names).size).toBe(names.length);
});

test("a deleted comment can be brought back", async ({ page, signIn }) => {
  await signIn("mara");
  await open(page, "/@mara/stairwell-hymn");
  const comment = page.locator(".comment", { hasText: "pulled over to listen" });

  await comment.getByRole("button", { name: "Delete comment" }).click();
  await expect(comment).toHaveCount(0);
  await expect(page.locator("#comments-title")).toHaveText("8 comments");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(comment).toBeVisible();
  await comment.getByRole("button", { name: "Delete comment" }).click();
  // Leaving the page doesn't lose the delete.
  await open(page, "/feed");
  await expect(async () => {
    await open(page, "/@mara/stairwell-hymn");
    await expect(comment).toHaveCount(0, { timeout: 500 });
  }).toPass({ timeout: 5000 });
});

test("a comment lands where writing started, not on an old click", async ({ page, signIn }) => {
  await signIn("listener");
  await open(page, "/@mara/stairwell-hymn");
  const wave = page.locator(".hero .wave-hit");
  const box = (await wave.boundingBox())!;

  await wave.click({ position: { x: 20, y: 40 } });
  await expect.poll(() => position(page)).toBeGreaterThan(0);
  await page.getByLabel("Position in track").fill("100");
  await expect(page.locator(".at-chip")).toContainText("at 1:4");
  await page.getByLabel("Write a comment").focus();
  await expect(page.getByRole("button", { name: "Don't pin to a moment" })).toBeVisible();
  await page.getByRole("button", { name: "Don't pin to a moment" }).click();
  await expect(page.locator(".at-chip")).toHaveCount(0);
  await page.getByLabel("Write a comment").fill("About all of it");
  await page.getByRole("button", { name: "Comment", exact: true }).click();
  await expect(
    page
      .locator(".comment", { hasText: "About all of it" })
      .getByRole("button", { name: /^Play from/ }),
  ).toHaveCount(0);
  await wave.hover({ position: { x: box.width / 2, y: 40 } });
  await expect(page.locator(".wave-point")).toHaveText("1:14");
});

test("playlists: like, find it in the library, queue it, tick tracks in and out", async ({
  page,
  signIn,
}) => {
  await signIn("listener");
  await open(page, "/@mara/sets/songs-with-doors-in-them");
  await page.locator(".track-bar").getByRole("button", { name: /^Like/ }).click();
  await expect(page.locator(".track-bar").getByRole("button", { name: "Like, 1" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator(".track-bar").getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Add all to queue" }).click();
  await expect(player(page)).toBeVisible();
  await page.locator(".line").nth(1).getByRole("button", { name: "Like Radiator, Slowed" }).click();
  await open(page, "/library/playlists");
  await expect(page.getByRole("heading", { name: "Liked" })).toBeVisible();
  await expect(
    page.locator("main").getByRole("link", { name: "Songs with doors in them" }).first(),
  ).toBeVisible();

  await signIn("mara");
  await open(page, "/@mara/radiator-slowed");
  await page.locator(".track-bar").getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Add to playlist" }).click();
  const box = page.getByRole("checkbox", { name: /Songs with doors in them/ });

  await expect(box).toBeChecked();
  await box.uncheck();
  await expect(page.getByRole("dialog")).toContainText("3 tracks");
  await open(page, "/@mara/sets/songs-with-doors-in-them");
  await expect(page.locator(".line")).toHaveCount(3);
});

test("a dead stream can be tried again from the row it is in", async ({ page }) => {
  let dead = true;

  await page.route("**/media/audio/**", (r) => (dead ? r.abort() : r.continue()));
  await open(page, "/@mara/tracks");
  const post = page.getByRole("article").first();

  await post.getByRole("button", { name: /^Play/ }).click();
  await expect(post.locator(".play-error")).toBeVisible();
  dead = false;
  await post.getByRole("button", { name: "Try again" }).click();
  await expect(post.getByRole("button", { name: /^Pause/ })).toBeVisible();
  await expect(post.locator(".play-error")).toHaveCount(0);
});

test("keys: list, like, step through posts, and off", async ({ page, signIn }) => {
  await signIn("mara");
  await open(page, "/@mara/tracks");
  await page.keyboard.press("j");
  await expect(page.getByRole("article").nth(0).locator(".post-title a")).toBeFocused();
  await page.keyboard.press("j");
  await expect(page.getByRole("article").nth(1).locator(".post-title a")).toBeFocused();
  await page.keyboard.press("k");
  await expect(page.getByRole("article").nth(0).locator(".post-title a")).toBeFocused();
  await page.getByRole("article").nth(0).getByRole("button", { name: /^Play/ }).click();
  const like = player(page).getByRole("button", { name: "Like" });

  await expect(like).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("l");
  await expect(like).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("?");
  const list = page.getByRole("dialog", { name: "Keyboard shortcuts" });

  await list.getByRole("checkbox", { name: /letter keys/ }).uncheck();
  await list.getByRole("button", { name: "Close" }).click();
  await page.keyboard.press("m");
  await expect(player(page).getByRole("button", { name: "Mute" })).toBeVisible();
});

test("the queue gives focus back and closes on a click elsewhere", async ({ page }) => {
  await open(page, "/@mara/stairwell-hymn");
  await page.locator(".hero").getByRole("button", { name: /^Play/ }).click();
  const button = player(page).getByRole("button", { name: "Queue", exact: true });

  await button.click();
  const queue = page.getByRole("dialog", { name: "Queue" });

  await expect(
    queue.getByRole("button", { name: "Play Stairwell Hymn by Mara Voss, 2 minutes 28 seconds" }),
  ).toBeVisible();
  await queue.press("Escape");
  await expect(button).toBeFocused();
  await button.click();
  await page.locator(".comments").click({ position: { x: 5, y: 5 } });
  await expect(queue).toBeHidden();
  await button.click();
  await button.click();
  await expect(queue).toBeHidden();
});

test("a link the browser won't copy is shown to copy by hand", async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.reject(new Error("no")) },
    }),
  );
  await open(page, "/@mara/stairwell-hymn");
  await page.locator(".track-bar").getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Copy link" }).click();
  await expect(page.getByRole("dialog", { name: "Copy this link" }).getByLabel("Link")).toHaveValue(
    /\/@mara\/stairwell-hymn$/,
  );
});

test("artists and public playlists have an RSS link", async ({ page, signIn }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.reject(new Error("no")) },
    }),
  );
  const feed = page.locator('link[rel="alternate"][type="application/rss+xml"]');
  const copied = page.getByRole("dialog", { name: "Copy this link" });

  for (const path of ["/@mara", "/@mara/sets/songs-with-doors-in-them"]) {
    await open(page, path);
    await expect(feed).toHaveAttribute("href", new RegExp(`^http.*${path}/feed.xml$`));
    await page.locator("main").getByRole("button", { name: "More", exact: true }).first().click();
    await page.getByRole("menuitem", { name: "Copy RSS link" }).click();
    await expect(copied.getByLabel("Link")).toHaveValue(new RegExp(`${path}/feed.xml$`));
    await page.keyboard.press("Escape");
  }

  // On your own profile it is the only thing in the menu.
  await signIn("mara");
  await open(page, "/@mara");
  await page.locator(".profile-actions").getByRole("button", { name: "More" }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Copy RSS link"]);
});

test("on a phone the player opens in full", async ({ page, signIn }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn("listener");
  await open(page, "/@mara/sets/songs-with-doors-in-them");
  await page.locator(".hero").getByRole("button", { name: /^Play/ }).click();
  await page.getByRole("button", { name: "Open the player" }).click();
  const full = page.getByRole("dialog", { name: "Now playing" });

  await full.getByRole("button", { name: "Shuffle" }).click();
  await full.getByRole("button", { name: "Shuffle" }).click();
  await full.getByRole("button", { name: "Next track" }).click();
  await expect(full.locator(".full-name")).toHaveText("Radiator, Slowed");
  await full.getByRole("button", { name: "Remove Window Study No. 3" }).click();
  await full.locator(".full-name").click();
  await expect(full).toBeHidden();
  await expect(page).toHaveURL("/@mara/radiator-slowed");
  // The link that names a feature must be readable without its hidden label.
  await expect(page.getByRole("link", { name: "Upload" })).toBeVisible();
});

test("signed out, Feed and Library don't both look like the open page", async ({ page }) => {
  await open(page, "/login?next=/feed");
  await expect(
    page.locator('.top-nav [aria-current="page"], .tabs-bar [aria-current="page"]'),
  ).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Forgot your password?" })).toBeVisible();
});
