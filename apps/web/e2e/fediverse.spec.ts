import { readFile } from "node:fs/promises";

import { expect, open, test } from "./fixtures";

const csv = (text: string) => ({
  name: "list.csv",
  mimeType: "text/csv",
  buffer: Buffer.from(text),
});

test("mute someone, and take it back in the settings", async ({ page, signIn }) => {
  await signIn("listener");
  await open(page, "/@mara");
  const more = page.locator(".profile-actions").getByRole("button", { name: "More" });

  await more.click();
  await page.getByRole("menuitem", { name: "Mute", exact: true }).click();
  await expect(page.locator(".toast")).toContainText("You muted Mara Voss");
  await expect(page.getByText("You muted this account.")).toBeVisible();
  await expect(
    page.locator(".profile-actions").getByRole("button", { name: /^Following/ }),
  ).toBeVisible();
  await open(page, "/feed");
  await expect(page.locator("main article").first()).toBeVisible();
  await expect(page.locator("main .main-col").getByRole("link", { name: "Mara Voss" })).toHaveCount(
    0,
  );
  await open(page, "/settings/privacy");
  await page.getByRole("button", { name: "Unmute" }).click();
  await expect(page.getByText("You haven't muted anyone.")).toBeVisible();
  await open(page, "/@mara");
  await more.click();
  await expect(page.getByRole("menuitem", { name: "Mute", exact: true })).toBeVisible();
});

test("a link that links back has a check mark, and the settings have the code", async ({
  page,
  signIn,
}) => {
  await open(page, "/@mara");
  const links = page.locator(".links li");
  const mark = page.getByRole("img", { name: "This page links back to Mara Voss" });

  await expect(links.filter({ hasText: "Tapes and records" }).locator(mark)).toBeVisible();
  await expect(links.filter({ hasText: "Newsletter" }).locator("[role=img]")).toHaveCount(0);
  await expect(links.first().getByRole("link")).toHaveAttribute("rel", /^me /);
  await signIn("mara");
  await open(page, "/settings");
  await expect(page.getByLabel("Get a check mark")).toHaveValue(
    /^<a rel="me" href="http[^"]+\/@mara">My music<\/a>$/,
  );
});

test("follow with an account on another server", async ({ page, baseURL }) => {
  let sent = "";

  await page.route("https://home.example/**", (route) => {
    sent = route.request().url();

    return route.fulfill({ contentType: "text/html", body: "<h1>Home</h1>" });
  });
  await open(page, "/@mara");
  await page.locator(".profile-actions").getByRole("button", { name: "Follow Mara Voss" }).click();
  await page.getByLabel("Your handle").fill("@me@down.example");
  await page.getByRole("button", { name: "Continue on my server" }).click();
  await expect(page.getByRole("alert")).toContainText("down.example");
  await page.getByLabel("Your handle").fill("@me@home.example");
  await page.getByRole("button", { name: "Continue on my server" }).click();
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
  expect(new URL(sent).searchParams.get("uri")).toBe(`${baseURL}/@mara`);

  // Someone from another server is looked up at their own address.
  await open(page, "/@pilot@tapegarden.example");
  await page
    .locator(".profile-actions")
    .getByRole("button", { name: /^Follow / })
    .click();
  await page.getByLabel("Your handle").fill("me@home.example");
  await page.getByRole("button", { name: "Continue on my server" }).click();
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
  expect(new URL(sent).searchParams.get("uri")).toBe("https://tapegarden.example/@pilot");

  // Signing in without wanting anything asks nothing about other servers.
  await open(page, "/login");
  await expect(page.getByLabel("Your handle")).toHaveCount(0);
});

test("arrive from another server to follow someone", async ({ page, signIn }) => {
  const link = (uri: string) => `/authorize_interaction?uri=${encodeURIComponent(uri)}`;

  await page.goto(link("acct:pilot@tapegarden.example"));
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel("Username or email").fill("listener");
  await page.getByLabel("Password").fill("listen-loudly");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/@pilot@tapegarden.example");
  await signIn("listener");
  await page.goto(link("https://tapegarden.example/@pilot"));
  await expect(page).toHaveURL("/@pilot@tapegarden.example");
  await page.goto(link("https://down.example/@x"));
  await expect(page).toHaveURL(/\/search\?q=/);
  await expect(page.getByRole("alert")).toContainText("down.example");
  await page.goto("/authorize_interaction");
  await expect(page).toHaveURL("/");
});

test("export and import who you follow", async ({ page, signIn }) => {
  await signIn("listener");
  await open(page, "/settings/lists");
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download list" }).click(),
  ]);

  expect(file.suggestedFilename()).toBe("follows-loft.example.csv");
  expect(await readFile(await file.path(), "utf8")).toContain("mara@loft.example,true,false,\n");

  const field = page.getByLabel("CSV file");
  const send = page.getByRole("button", { name: "Follow everyone on it" });

  await field.setInputFiles(csv("nothing here"));
  await send.click();
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await field.setInputFiles(csv("Account address\na@x.example\nb@x.example\n"));
  await send.click();
  await expect(page.locator(".import-state")).toContainText("Following 2 more accounts");
  await expect(page.getByText("Done with your list.")).toBeVisible({ timeout: 10_000 });
  await page.getByText("1 account couldn't be followed").click();
  await expect(page.getByText("@gone@closed.example")).toBeVisible();
});

test("an admin imports a list of blocked servers", async ({ page, signIn }) => {
  await signIn("ada");
  await open(page, "/moderation");
  await page
    .getByLabel("CSV file")
    .setInputFiles(csv("#domain,#severity\nbad.example,suspend\nmeh.example,silence\n"));
  await page.getByRole("button", { name: "Block all on the list" }).click();
  await expect(page.locator(".toast")).toHaveText(/1 server blocked\. 1 was left out\./);
  await expect(page.getByText("bad.example")).toBeVisible();
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download blocked servers" }).click(),
  ]);

  expect(await readFile(await file.path(), "utf8")).toContain("bad.example,suspend");
});
