import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";

import { addLanguage, languageCodes, SOURCE_LANGUAGE } from "./index.ts";

export * from "./index.ts";
export * from "./request.ts";

export const LOCALES_DIR = join(import.meta.dirname, "../locales");

// One file per language, named after its code. Adding a file adds the language.
for (const file of readdirSync(LOCALES_DIR)) {
  const code = basename(file, ".json");

  if (file.endsWith(".json") && code !== SOURCE_LANGUAGE) {
    addLanguage(code, JSON.parse(readFileSync(join(LOCALES_DIR, file), "utf8")) as object);
  }
}

export const isLanguage = (code: string) => languageCodes().includes(code);
