import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { contrast, shadesOf, STANDARD_COLOR } from "~/lib/accent";

const steps = ["00", "33", "66", "99", "cc", "ff"];
const colors = steps.flatMap((r) => steps.flatMap((g) => steps.map((b) => `#${r}${g}${b}`)));

describe("a server's own color", () => {
  it("leaves the standard one to the stylesheet", () => {
    expect(shadesOf(null)).toBeUndefined();
    expect(shadesOf(STANDARD_COLOR)).toBeUndefined();
    const css = readFileSync("app/styles/tokens.css", "utf8");

    expect(css).toContain(`--play: ${STANDARD_COLOR};`);
  });

  it("can be read in both themes, whatever it is", () => {
    const faint = colors.filter((color) => {
      const s = shadesOf(color) as Record<string, string>;

      return !(
        contrast(s["--on-hot"]!, s["--play"]!) >= 3 &&
        contrast(s["--on-hot"]!, s["--hot-fill"]!) >= 4.5 &&
        contrast(s["--hot-on-light"]!, "#ffffff") >= 3 &&
        contrast(s["--hot-on-dark"]!, "#131211") >= 4.5 &&
        contrast(s["--hot-text-on-light"]!, "#eae8e6") >= 4.5 &&
        contrast(s["--hot-text-on-dark"]!, "#2a2725") >= 5.5
      );
    });

    expect(faint).toEqual([]);
  });

  it("stays as chosen where it can already be read", () => {
    expect(shadesOf("#1a73e8")).toMatchObject({ "--play": "#1a73e8", "--on-hot": "#ffffff" });
    expect(shadesOf("#ffd400")).toMatchObject({ "--hot-fill": "#ffd400", "--on-hot": "#111010" });
  });
});
