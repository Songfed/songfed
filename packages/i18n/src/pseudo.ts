/**
 * Writes a pretend language, `pnpm --filter @app/i18n pseudo`. It accents and
 * lengthens every text, so what still looks normal in the app is not
 * translatable, and what no longer fits shows up before a real translation does.
 */
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = join(import.meta.dirname, "../locales");
const file = join(dir, "en-XA.json");

const from = "aceinosuyzACEINOSUYZ";
const to = "áçéíñöšúýžÁÇÉÍÑÖŠÚÝŽ";
const accent = (text: string) =>
  text
    .split(/(\{\{[^}]+\}\}|<\/?\w+>|https?:\S+)/)
    .map((part, i) => (i % 2 ? part : part.replace(/\w/g, (c) => to[from.indexOf(c)] ?? c)))
    .join("");
const longer = (text: string) => `[${accent(text)}${"~".repeat(Math.ceil(text.length / 4))}]`;

type Tree = { [key: string]: string | Tree };
const convert = (tree: Tree): Tree =>
  Object.fromEntries(
    Object.entries(tree).map(([key, value]) => [
      key,
      typeof value === "string" ? longer(value) : convert(value),
    ]),
  );

if (process.argv.includes("--remove")) {
  rmSync(file, { force: true });
} else {
  const english = JSON.parse(readFileSync(join(dir, "en.json"), "utf8")) as Tree;

  writeFileSync(file, JSON.stringify(convert(english), null, 2));
}
