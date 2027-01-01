import type { Page } from "@playwright/test";

import { expect, open, player, test } from "./fixtures";

const pages: [path: string, who?: "mara" | "listener" | "ada"][] = [
  ["/"],
  ["/tags/ambient"],
  ["/login"],
  ["/@mara/stairwell-hymn"],
  ["/", "listener"],
  ["/feed", "listener"],
  ["/library", "listener"],
  ["/library/likes", "listener"],
  ["/library/following", "listener"],
  ["/search?q=dub", "listener"],
  ["/@mara", "listener"],
  ["/@mara/stairwell-hymn", "listener"],
  ["/library/playlists", "mara"],
  ["/@mara/sets", "mara"],
  ["/@mara/sets/songs-with-doors-in-them", "mara"],
  ["/@mara/stairwell-hymn/edit", "mara"],
  ["/upload", "mara"],
  ["/notifications", "mara"],
  ["/settings", "mara"],
  ["/settings/privacy", "mara"],
  ["/settings/uploads", "mara"],
  ["/settings/sign-in", "mara"],
  ["/settings/delete", "mara"],
  ["/admin", "ada"],
  ["/admin/logo", "ada"],
  ["/admin/sign-ups", "ada"],
  ["/admin/team", "ada"],
  ["/moderation", "ada"],
];

/** Reloads with scripts and fonts held back, and lists what moves once they are in. */
async function movedOnReload(page: Page) {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });

  await page.route(/\.(js|woff2)(\?|$)/, async (route) => {
    await held;
    await route.continue().catch(() => {});
  });
  expect((await page.reload({ waitUntil: "commit" }))?.ok()).toBe(true);
  await page.locator(".dock").waitFor({ state: "attached" });
  await page.waitForTimeout(400); // longer than any browser waits for a font
  await page.evaluate(() => {
    const seen = [
      ...document.querySelectorAll("header, header *, main, main *, .tabs-bar, .tabs-bar *"),
    ];

    Object.assign(window, { before: seen.map((el) => [el, el.getBoundingClientRect()]) });
  });
  release();
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(200);
  await page.unrouteAll({ behavior: "ignoreErrors" });

  return page.evaluate(() =>
    (window as unknown as { before: [Element, DOMRect][] }).before
      .flatMap(([el, a]) => {
        const b = el.getBoundingClientRect();
        const same = (["x", "y", "width", "height"] as const).every(
          (k) => Math.abs(a[k] - b[k]) <= 1,
        );

        return same
          ? []
          : [
              `${el.tagName}.${el.getAttribute("class") ?? ""} ${[a.x, a.y, a.width, a.height].map(Math.round)} to ${[b.x, b.y, b.width, b.height].map(Math.round)}`,
            ];
      })
      .slice(0, 5),
  );
}

for (const width of [1280, 390]) {
  for (const playing of [false, true]) {
    test(`nothing moves on reload at ${width}px ${playing ? "with" : "without"} a track in the player`, async ({
      page,
      signIn,
    }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height: 860 });

      if (playing) {
        await open(page, "/@mara/stairwell-hymn");
        await page.locator(".hero").getByRole("button", { name: /^Play/ }).click();
        await player(page)
          .getByRole("button", { name: /^Pause/ })
          .click();
      }

      let signedIn: string | undefined;

      for (const [path, who] of pages) {
        if (who && who !== signedIn) {
          await signIn((signedIn = who));
        }

        await open(page, path);
        expect.soft(await movedOnReload(page), `${path} ${who ?? "visitor"}`).toEqual([]);
      }
    });
  }
}

for (const width of [1280, 390]) {
  test(`play buttons sit in the middle of their covers at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 860 });
    // On a phone, cards keep the button in the corner on purpose.
    const kinds = width > 760 ? ".mini-art, .line-art, .card-art" : ".mini-art, .line-art";
    const seen = new Set<string>();

    for (const path of ["/", "/@mara/stairwell-hymn", "/@mara/sets/songs-with-doors-in-them"]) {
      await open(page, path);
      const covers = await page.locator(`:is(${kinds})`).evaluateAll((all) =>
        all
          .filter((el) => el.checkVisibility() && el.querySelector(".play"))
          .map((el) => {
            const art = el.querySelector(".artwork")!.getBoundingClientRect();
            const play = el.querySelector(".play")!.getBoundingClientRect();

            return {
              kind: el.className,
              x: play.x + play.width / 2 - art.x - art.width / 2,
              y: play.y + play.height / 2 - art.y - art.height / 2,
            };
          }),
      );

      for (const { kind, x, y } of covers) {
        seen.add(kind);
        expect(Math.abs(x), `${kind} on ${path}, sideways`).toBeLessThan(0.6);
        expect(Math.abs(y), `${kind} on ${path}, up and down`).toBeLessThan(0.6);
      }
    }

    expect([...seen]).toContain("mini-art");
  });
}
