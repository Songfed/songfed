import { expect, open, test } from "./fixtures";

const svg = {
  name: "logo.svg",
  mimeType: "image/svg+xml",
  buffer: Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="#7fd1ff"/></svg>',
  ),
};

test("settings are separate pages, and each one saves on its own", async ({ page, signIn }) => {
  await signIn("mara");
  await open(page, "/settings");
  const tabs = page.getByRole("navigation", { name: "Settings pages" });

  await expect(tabs.getByRole("link")).toHaveText([
    "Profile",
    "Privacy",
    "Uploads",
    "Follows",
    "Email and password",
    "Delete account",
  ]);
  await tabs.getByRole("link", { name: "Privacy" }).click();
  await expect(page).toHaveURL("/settings/privacy");
  await expect(page.getByLabel("Display name")).toHaveCount(0);
  await page.getByLabel("Approve followers yourself").check();
  await tabs.getByRole("link", { name: "Uploads" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Keep editing" }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator(".toast")).toContainText("Saved.");
  await tabs.getByRole("link", { name: "Uploads" }).click();
  await page.getByLabel("License for new tracks").selectOption("cc-by");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator(".toast").last()).toContainText("Saved.");
  await page.reload();
  await expect(page.getByLabel("License for new tracks")).toHaveValue("cc-by");
  await open(page, "/settings/privacy");
  await expect(page.getByLabel("Approve followers yourself")).toBeChecked();
});

test("on a phone, every settings page is in view", async ({ page, signIn }) => {
  await signIn("mara");
  await page.setViewportSize({ width: 320, height: 700 });
  await open(page, "/settings");

  for (const link of await page
    .getByRole("navigation", { name: "Settings pages" })
    .getByRole("link")
    .all()) {
    await expect(link).toBeInViewport({ ratio: 0.99 });
  }
});

test("the banner is under the avatar and as wide as the other fields", async ({ page, signIn }) => {
  await signIn("mara");
  await open(page, "/settings");
  const box = async (name: RegExp) =>
    (await page.getByRole("button", { name }).first().boundingBox())!;
  const avatar = await box(/image: avatar/);
  const banner = await box(/image: banner/);
  const field = (await page.getByLabel("Display name").boundingBox())!;

  expect(banner.y).toBeGreaterThan(avatar.y + avatar.height);
  expect([avatar.x, banner.x]).toEqual([field.x, field.x]);
  expect(banner.width).toBe(field.width);
});

test("an account is deleted only with the right password", async ({ page, signIn }) => {
  await signIn("mara");
  await open(page, "/settings/delete");
  await page.getByLabel("Your password").fill("wrong-password");
  await page.getByRole("button", { name: "Delete account" }).click();
  await expect(page.getByLabel("Your password")).toHaveAttribute("aria-invalid", "true");
});

test("an admin renames the server and describes it", async ({ page, signIn, browser, baseURL }) => {
  await signIn("ada");
  await open(page, "/feed");
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Server settings" }).click();
  await expect(page).toHaveURL("/admin");
  await page.getByLabel("Server name").fill("Night Shift");
  await page.getByLabel("Description").fill("Music made after midnight.");
  await page.getByLabel("Contact email").fill("");
  await expect(page.getByLabel("Main language")).toHaveValue("en");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator(".logo")).toHaveText("Night Shift");
  await expect(page).toHaveTitle("Server settings | Night Shift");

  const visitor = await browser.newPage({ baseURL });

  await open(visitor, "/");
  await expect(visitor.getByRole("heading", { level: 1 })).toContainText("Night Shift");
  await expect(visitor.getByText("Music made after midnight.").first()).toBeVisible();
  await visitor.close();
});

test("an admin sets a logo, and a failed one is not shown", async ({ page, signIn, mock }) => {
  await signIn("ada");
  await open(page, "/admin/logo");
  const file = page.locator(".picker input[type=file]");

  await mock("fail=1");
  await file.setInputFiles(svg);
  await expect(page.locator(".toast")).toBeVisible();
  await expect(page.locator(".picker-face img")).toHaveCount(0);

  await file.setInputFiles(svg);
  const logo = page.locator("img.mark");

  await expect(logo).toBeVisible();
  const src = (await logo.getAttribute("src"))!;

  await expect(page.locator('link[rel="icon"]')).toHaveAttribute("href", src);
  const manifest = await (await page.request.get("/site.webmanifest")).json();

  expect(manifest.icons).toHaveLength(1);
  await page.getByRole("button", { name: "Remove logo" }).click();
  await expect(logo).toHaveCount(0);
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute("href", "/favicon.svg");
});

test("an admin hides the name next to the logo", async ({ page, signIn, browser, baseURL }) => {
  await signIn("ada");
  await open(page, "/admin/logo");
  const logo = page.locator(".logo");

  await expect(logo).toHaveText("The Loft");
  const show = page.getByLabel("Show the name next to the logo");

  await show.uncheck();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator(".toast")).toContainText("Saved.");
  await expect(logo).toHaveText("");

  const visitor = await browser.newPage({ baseURL });

  await open(visitor, "/");
  const home = visitor.locator(".logo");

  await expect(home.locator(".mark")).toBeVisible();
  await expect(home).toHaveText("");
  await expect(home).toHaveAccessibleName(/The Loft/);
  await visitor.close();

  await page.reload();
  await expect(show).not.toBeChecked();
  await show.check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(logo).toHaveText("The Loft");
});

test("an admin picks a primary color for everyone", async ({ page, signIn, browser, baseURL }) => {
  const visitor = await browser.newPage({ baseURL });
  const play = visitor.locator(".play").first();

  await open(visitor, "/");
  await expect(play).toHaveCSS("background-color", "rgb(255, 74, 28)");

  await signIn("ada");
  await open(page, "/admin/color");
  const color = page.getByLabel("Primary color");
  const preview = page.locator(".color-preview .play").first();

  await expect(color).toHaveValue("#ff4a1c");
  await color.fill("#ffd400");
  await expect(preview).toHaveCSS("background-color", "rgb(255, 212, 0)");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator(".toast")).toContainText("Saved.");
  await open(visitor, "/");
  await expect(play).toHaveCSS("background-color", "rgb(255, 212, 0)");
  await expect(play).toHaveCSS("color", "rgb(17, 16, 16)");

  // The preview has both themes, whatever the page has, and black labels keep a light shade.
  const panes = page.locator(".color-preview > div");

  await expect(panes.nth(0)).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(panes.nth(1)).toHaveCSS("background-color", "rgb(19, 18, 17)");
  await expect(panes.nth(1).locator("b")).toHaveCSS("color", "rgb(255, 212, 0)");
  await open(visitor, "/@mara/stairwell-hymn");
  const wave = visitor.locator(".hero .wave canvas");

  await expect(wave).toHaveCSS("outline-color", "rgb(255, 212, 0)");
  // The lower half: the same color, fainter.
  await expect(wave).toHaveCSS("text-decoration-color", /^color\(srgb 1 0\.83\d* 0 \/ 0\.55\)$/);

  // The preview shows the standard color too, not the one the page has now.
  await color.fill("#ff4a1c");
  await expect(preview).toHaveCSS("background-color", "rgb(255, 74, 28)");
  await color.fill("#ffd400");
  await page.getByRole("button", { name: "Use the standard color" }).click();
  await expect(color).toHaveValue("#ff4a1c");
  await expect(page.getByRole("button", { name: "Use the standard color" })).toHaveCount(0);
  await open(visitor, "/");
  await expect(play).toHaveCSS("background-color", "rgb(255, 74, 28)");
  await visitor.close();
});

test("an admin closes sign-ups", async ({ page, signIn, browser, baseURL }) => {
  await signIn("ada");
  await open(page, "/admin/sign-ups");
  await page.getByLabel("Let anyone create an account").uncheck();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator(".toast")).toContainText("Saved.");
  const visitor = await browser.newPage({ baseURL });

  await open(visitor, "/register");
  await expect(visitor.getByRole("heading", { name: "Registration is closed" })).toBeVisible();
  await visitor.close();
});

test("an admin builds a team; others can't see these pages", async ({ page, signIn }) => {
  await signIn("ada");
  await open(page, "/admin/team");
  const people = page.locator(".blocks li");

  await expect(people).toHaveCount(1);
  await expect(people.first()).toContainText("Admin, you");
  await page.getByLabel("Username").fill("nobody_here");
  await page.getByRole("button", { name: "Add to team" }).click();
  await expect(page.getByLabel("Username")).toHaveAttribute("aria-invalid", "true");
  await page.getByLabel("Username").fill("@listener");
  await page.getByRole("button", { name: "Add to team" }).click();
  await expect(people).toHaveCount(2);

  await signIn("listener");
  expect((await page.goto("/moderation"))!.status()).toBe(200);
  expect((await page.goto("/admin"))!.status()).toBe(403);
  await expect(page.getByRole("link", { name: "Logo" })).toHaveCount(0);

  await signIn("ada");
  await open(page, "/admin/team");
  await people.getByRole("button", { name: /^Remove/ }).click();
  await expect(people).toHaveCount(1);
});
