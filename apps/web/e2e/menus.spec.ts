import { expect, open, test } from "./fixtures";

const pages: [path: string, who?: "mara" | "listener"][] = [
  ["/"],
  ["/", "listener"],
  ["/@mara", "listener"],
  ["/@mara/stairwell-hymn", "listener"],
  ["/@mara/sets/songs-with-doors-in-them", "mara"],
];

/** Opens a menu and lists every place it is seen in, frame by frame. */
async function placesSeen(button: HTMLButtonElement) {
  const menu = button.popoverTargetElement as HTMLElement;
  const places = new Set<string>();
  const look = () => {
    if (!menu.checkVisibility({ visibilityProperty: true })) return;
    const { left, top } = menu.getBoundingClientRect();
    places.add(`${Math.round(left)},${Math.round(top)}`);
  };
  button.click();
  look();
  for (let frame = 0; frame < 10; frame++) {
    await new Promise(requestAnimationFrame);
    look();
  }
  return { places: [...places], focused: menu.contains(document.activeElement) };
}

for (const [path, who] of pages)
  test(`menus open in one place on ${path} for ${who ?? "a visitor"}`, async ({ page, signIn }) => {
    if (who) await signIn(who);
    await open(page, path);
    const buttons = page.locator("button[popovertarget]:visible");
    const count = Math.min(await buttons.count(), 6);
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      await buttons.nth(i).scrollIntoViewIfNeeded();
      // Twice: the second time the menu still has its place from the first.
      for (const time of ["first", "second"]) {
        const { places, focused } = await buttons.nth(i).evaluate(placesSeen);
        expect(places, `menu ${i}, ${time} time`).toHaveLength(1);
        expect(focused, `menu ${i} has the focus`).toBe(true);
        await page.keyboard.press("Escape");
        await expect(page.getByRole("menu")).toBeHidden();
      }
    }
  });
