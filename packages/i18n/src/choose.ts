/** The language cookie. It holds a language that the visitor chose. */
export const LANGUAGE_COOKIE = "lang";

/** "hy" -> "Հայերեն": people look for their language by its own name. */
export function languageName(code: string): string {
  const name = new Intl.DisplayNames([code], { type: "language" }).of(code) ?? code;

  return name.charAt(0).toLocaleUpperCase(code) + name.slice(1);
}

const RIGHT_TO_LEFT = new Set(["ar", "ckb", "dv", "fa", "he", "ps", "sd", "ug", "ur", "yi"]);

export const directionOf = (code: string) =>
  RIGHT_TO_LEFT.has(code.split("-")[0]!) ? "rtl" : "ltr";

/** The available language for a wanted one: the same, then "pt" for "pt-BR", then "pt-BR" for "pt". */
function match(wanted: string, available: readonly string[]) {
  const code = wanted.toLowerCase();
  const base = code.split("-")[0]!;

  return (
    available.find((a) => a.toLowerCase() === code) ??
    available.find((a) => a.toLowerCase() === base) ??
    available.find((a) => a.toLowerCase().split("-")[0] === base)
  );
}

/** The first wanted language that is available. */
export function pickLanguage(
  wanted: readonly (string | null | undefined)[],
  available: readonly string[],
): string | undefined {
  for (const code of wanted) {
    const found = code && match(code, available);

    if (found) {
      return found;
    }
  }

  return undefined;
}

/** "hy;q=0.8, en-US" -> ["en-US", "hy"] */
export function parseAcceptLanguage(header: string | null | undefined): string[] {
  return (header ?? "")
    .slice(0, 1000)
    .split(",")
    .map((part) => {
      const [code = "", ...params] = part.trim().split(";");
      const q = params.map((p) => /^\s*q=([\d.]+)\s*$/.exec(p)?.[1]).find(Boolean);

      return { code: code.trim(), q: q ? Number(q) : 1 };
    })
    .filter(({ code, q }) => code && code !== "*" && q > 0)
    .sort((a, b) => b.q - a.q)
    .map(({ code }) => code);
}
