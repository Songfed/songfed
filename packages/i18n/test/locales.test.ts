import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { languageCodes, LOCALES_DIR } from "../src/node.ts";

type Tree = { [key: string]: string | Tree };

const read = (code: string) =>
  JSON.parse(readFileSync(join(LOCALES_DIR, `${code}.json`), "utf8")) as Tree;
const flatten = (tree: Tree, path = ""): [string, string][] =>
  Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string" ? [[path + key, value]] : flatten(value, `${path}${key}.`),
  );
const withoutPlural = (key: string) => key.replace(/_(zero|one|two|few|many|other)$/, "");
/** The braces and tags of a text, which a translation must keep. */
const parts = (text: string) =>
  [...new Set(text.match(/\{\{[^}]+\}\}|<\/?\w+>/g))].sort().join(" ");

const english = new Map(flatten(read("en")).map(([key, text]) => [withoutPlural(key), text]));

describe.each(languageCodes())("%s.json", (code) => {
  const texts = flatten(read(code)).filter(([, text]) => text !== "");

  it("has only texts that the app uses", () => {
    const unknown = texts.map(([key]) => key).filter((key) => !english.has(withoutPlural(key)));

    expect(unknown).toEqual([]);
  });

  it("keeps the braces and tags of the English text", () => {
    const broken = texts
      .filter(([key, text]) => {
        const wanted = parts(english.get(withoutPlural(key)) ?? "");
        // "One track" may leave the number out.
        const one = /_(zero|one|two)$/.test(key) && !text.includes("{{count");

        return parts(text) !== (one ? wanted.replace(/\{\{count[^}]*\}\} ?/, "").trim() : wanted);
      })
      .map(([key]) => key);

    expect(broken).toEqual([]);
  });
});
