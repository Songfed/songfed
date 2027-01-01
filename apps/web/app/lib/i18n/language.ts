import {
  addLanguage,
  currentLanguage,
  LANGUAGE_COOKIE,
  languageName,
  pickLanguage,
  readLanguageFrom,
  SOURCE_LANGUAGE,
} from "@app/i18n";
import { useSyncExternalStore } from "react";

/** One file per language, downloaded only by people who read it. English is always there. */
const files = import.meta.glob<{ default: object }>([
  "../../../../../packages/i18n/locales/*.json",
  "!**/en.json",
]);
const loaders = new Map(
  Object.entries(files).map(([path, load]) => [/([\w-]+)\.json$/.exec(path)![1]!, load]),
);
const codes = [SOURCE_LANGUAGE, ...loaders.keys()].sort();

export const languages = codes.map((code) => ({ code, name: languageName(code) }));

let shown = SOURCE_LANGUAGE;
const listeners = new Set<() => void>();

/** Starts or switches the browser's language. Until a file has arrived, nothing changes. */
export async function showLanguage(code: string) {
  if (code !== SOURCE_LANGUAGE) {
    addLanguage(code, (await loaders.get(code)!()).default);
  }

  shown = code;
  readLanguageFrom(() => shown);
  listeners.forEach((fn) => fn());
}

/** The visitor's choice for this browser. null goes back to the browser's own language. */
export async function setLanguage(choice: string | null, mainLanguage: string) {
  const age = choice ? 31_536_000 : 0;

  document.cookie = `${LANGUAGE_COOKIE}=${choice ?? ""}; Path=/; Max-Age=${age}; SameSite=Lax`;
  const wanted = [choice, ...navigator.languages, mainLanguage];

  await showLanguage(pickLanguage(wanted, codes) ?? SOURCE_LANGUAGE);
}

/** The language on screen. The page is drawn again when it changes. */
export const useLanguage = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);

      return () => void listeners.delete(fn);
    },
    currentLanguage,
    currentLanguage,
  );
