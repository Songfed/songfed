import AxeBuilder from "@axe-core/playwright";

import { expect, open, test } from "./fixtures";

const pages: [path: string, who?: "mara" | "listener" | "ada"][] = [
  ["/"],
  ["/", "listener"],
  ["/feed", "listener"],
  ["/library", "listener"],
  ["/library/likes", "listener"],
  ["/library/playlists", "mara"],
  ["/library/following", "listener"],
  ["/search"],
  ["/search?q=dub", "listener"],
  ["/tags/ambient"],
  ["/@mara", "listener"],
  ["/@mara/tracks"],
  ["/@mara/sets"],
  ["/@mara/followers"],
  ["/@pilot@tapegarden.example", "listener"],
  ["/@mara/stairwell-hymn", "listener"],
  ["/@mara/stairwell-hymn"],
  ["/@mara/stairwell-hymn/edit", "mara"],
  ["/@mara/sets/songs-with-doors-in-them", "mara"],
  ["/upload", "mara"],
  ["/stats", "mara"],
  ["/stats?days=364", "mara"],
  ["/stats", "ada"],
  ["/notifications", "mara"],
  ["/settings", "mara"],
  ["/settings/privacy", "mara"],
  ["/settings/uploads", "mara"],
  ["/settings/lists", "mara"],
  ["/settings/sign-in", "mara"],
  ["/settings/delete", "mara"],
  ["/admin", "ada"],
  ["/admin/logo", "ada"],
  ["/admin/color", "ada"],
  ["/admin/sign-ups", "ada"],
  ["/admin/privacy", "ada"],
  ["/admin/terms", "ada"],
  ["/admin/team", "ada"],
  ["/privacy"],
  ["/moderation", "ada"],
  ["/login"],
  ["/register"],
  ["/forgot-password"],
  ["/reset-password?token=x"],
  ["/@nobody"],
];

for (const [path, who] of pages) {
  test(`${path} ${who ?? "visitor"}: accessible in both themes, fits every width`, async ({
    page,
    signIn,
  }) => {
    if (who) {
      await signIn(who);
    }

    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await open(page, path);
      const { violations } = await new AxeBuilder({ page }).analyze();

      expect(
        violations.map(
          (v) =>
            `${colorScheme} ${v.id}: ${v.nodes
              .slice(0, 4)
              .map((n) => n.target.join(" "))
              .join(" | ")}`,
        ),
      ).toEqual([]);
    }

    for (const width of [320, 390, 768, 1024, 1600]) {
      await page.setViewportSize({ width, height: 800 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
        `overflow at ${width}`,
      ).toBeLessThanOrEqual(0);
    }

    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  });
}
