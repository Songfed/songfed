import type { CSSProperties } from "react";

/** The colour a server has until an admin chooses another. Its tones are in styles/tokens.css. */
export const STANDARD_COLOR = "#ff4a1c";

const WHITE = "#ffffff";
const BLACK = "#111010";
/** The page, and the tint of it on which text is hardest to read. */
const LIGHT = { page: WHITE, tint: "#eae8e6" };
const DARK = { page: "#131211", tint: "#2a2725" };

type Three = [number, number, number];

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const fromLinear = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

const linear = (hex: string) =>
  [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255)) as Three;

const luminance = (hex: string) => {
  const [r, g, b] = linear(hex);

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** From 1 (the same) to 21 (black on white), as WCAG counts it. */
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a) + 0.05, luminance(b) + 0.05];

  return Math.max(x, y) / Math.min(x, y);
}

/** OKLab keeps the hue when only the lightness changes. */
function toOklab(hex: string): Three {
  const [r, g, b] = linear(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function toRgb([L, a, b]: Three): Three {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;

  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** The same hue at another lightness, less vivid where a screen can't show it as vivid. */
function atLightness([, a, b]: Three, lightness: number) {
  const shown = (vivid: number) => toRgb([lightness, a * vivid, b * vivid]);
  let vivid = 1;

  while (vivid > 0 && shown(vivid).some((v) => v < -0.001 || v > 1.001)) {
    vivid -= 0.02;
  }

  const channels = shown(Math.max(0, vivid)).map((v) =>
    Math.round(255 * fromLinear(Math.min(1, Math.max(0, v))))
      .toString(16)
      .padStart(2, "0"),
  );

  return `#${channels.join("")}`;
}

/** The nearest shade of a colour that stands out enough from what is behind it. */
function shade(hex: string, behind: string, enough: number) {
  if (contrast(hex, behind) >= enough) {
    return hex;
  }

  const lab = toOklab(hex);
  const step = luminance(behind) > 0.18 ? -0.01 : 0.01;

  for (let l = lab[0] + step; l > 0 && l < 1; l += step) {
    const next = atLightness(lab, l);

    if (contrast(next, behind) >= enough) {
      return next;
    }
  }

  return step < 0 ? BLACK : WHITE;
}

/**
 * Every tone of a server's own colour, as the variables that tokens.css sets for the standard one.
 * Any colour works: 3:1 for lines and symbols and 4.5:1 for text, in both themes.
 */
export function shadesOf(color: string | null | undefined): CSSProperties | undefined {
  if (!color || color === STANDARD_COLOR) {
    return undefined;
  }

  const darkInk = contrast(color, WHITE) < 3;

  // Dark backgrounds ask for more, because the ones behind covers are lighter than the page.
  return {
    "--play": color,
    "--play-hover": `color-mix(in oklab, ${color} 88%, ${darkInk ? "white" : "black"})`,
    "--on-hot": darkInk ? BLACK : WHITE,
    "--hot-on-light": shade(color, LIGHT.page, 3),
    "--hot-on-dark": shade(color, DARK.page, 4.5),
    "--hot-text-on-light": shade(color, LIGHT.tint, 4.5),
    "--hot-text-on-dark": shade(color, DARK.tint, 5.5),
    "--hot-fill": darkInk ? color : shade(color, WHITE, 4.5),
  } as CSSProperties;
}
