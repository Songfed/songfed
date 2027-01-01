import { expect, open, test, wav } from "./fixtures";

const audio = { name: "Night_shift take 2.wav", mimeType: "audio/wav", buffer: wav() };

test("create an account, with the server's own field errors", async ({ page }) => {
  await open(page, "/register");
  await page.getByLabel("Username").fill("mara");
  await page.getByLabel("Email").fill("new@example.com");
  await page.getByLabel("Password").fill("long-enough-pass");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByLabel("Username")).toHaveAttribute("aria-invalid", "true");
  await page.getByLabel("Username").fill("newcomer");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL("/feed");
});

test("closed registration says so", async ({ page, mock }) => {
  await mock("closed=1");
  await open(page, "/register");
  await expect(page.getByRole("heading", { name: "Registration is closed" })).toBeVisible();
});

test("a wrong password explains itself; sign out clears the player", async ({ page }) => {
  await open(page, "/login");
  await page.getByLabel("Username or email").fill("mara");
  await page.getByLabel("Password").fill("wrong-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByLabel("Password").fill("listen-loudly");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/feed");
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page.locator(".top").getByRole("link", { name: "Sign in" })).toBeVisible();
  await page.goto("/feed");
  await expect(page).toHaveURL(/\/login/);
});

test("password reset links work and expired ones say so", async ({ page }) => {
  await open(page, "/forgot-password");
  await page.getByLabel(/email/i).fill("mara@example.com");
  await page.locator("main form").getByRole("button").click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
  await open(page, "/reset-password?token=bad");
  await page.getByLabel("New password").fill("another-long-pass");
  await page.locator("main form").getByRole("button").click();
  await expect(page.getByRole("alert")).toContainText("expired");
  await open(page, "/verify-email?token=good");
  await expect(page.locator("main")).toContainText(/confirmed|verified/i);
});

test("upload, publish, edit, delete", async ({ page, signIn }) => {
  await signIn("mara");
  await open(page, "/upload");
  await page.getByTestId("file").setInputFiles(audio);
  await expect(page.getByLabel("Title")).toHaveValue("Night shift take 2");
  await page.getByLabel("Tags").fill("#Night deep-house");
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page).toHaveURL(/\/@mara\/night-shift/);
  await expect(page.getByRole("heading", { level: 1, name: "Night shift take 2" })).toBeVisible();
  // Processing finishes on its own, without a reload.
  await expect(page.locator(".hero .wave-hit")).toBeVisible({ timeout: 15_000 });
  await page.locator("main").getByRole("button", { name: "More" }).first().click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await page.getByLabel("Title").fill("Night shift, final");
  await page.locator("main form").getByRole("button", { name: /Save/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Night shift, final" })).toBeVisible();
  await page.locator("main").getByRole("button", { name: "More" }).first().click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete track" }).click();
  await expect(page).toHaveURL("/@mara");
});

test("upload: wrong files are refused, failures can be retried, leaving is confirmed", async ({
  page,
  signIn,
  mock,
}) => {
  await signIn("mara");
  await open(page, "/upload");
  await page
    .getByTestId("file")
    .setInputFiles({ name: "notes.pdf", mimeType: "application/pdf", buffer: Buffer.from("x") });
  await expect(page.getByRole("alert")).toContainText("notes.pdf");
  await mock("fail=1");
  await page.getByTestId("file").setInputFiles(audio);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator(".upload-status")).toContainText("Uploaded");
  await page.locator(".top").getByRole("link", { name: "Home", exact: true }).click();
  await page.getByRole("button", { name: "Stay here" }).click();
  await expect(page).toHaveURL("/upload");
  await page.getByRole("button", { name: "Discard" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Keep it" }).click();
  await expect(page.locator(".upload-status")).toBeVisible();
  await page.getByRole("button", { name: "Discard" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Discard" }).click();
  await expect(page.getByRole("button", { name: "Choose a file" })).toBeVisible();
});

test("settings save, and reject a wrong password", async ({ page, signIn }) => {
  await signIn("mara");
  await open(page, "/settings");
  await page.getByLabel("Location").fill("Halle");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.locator(".toast")).toBeVisible();
  await open(page, "/@mara");
  await expect(page.locator(".labels")).toContainText("Halle");
  await open(page, "/settings/sign-in");
  const form = page.locator("form", { has: page.getByLabel("New password") });

  await form.getByLabel("Current password").fill("wrong-password");
  await form.getByLabel("New password").fill("another-long-pass");
  await form.getByRole("button", { name: "Change password" }).click();
  await expect(form.getByLabel("Current password")).toHaveAttribute("aria-invalid", "true");
});
