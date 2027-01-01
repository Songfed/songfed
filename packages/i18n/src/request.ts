import { AsyncLocalStorage } from "node:async_hooks";

import {
  LANGUAGE_COOKIE,
  languageCodes,
  parseAcceptLanguage,
  pickLanguage,
  readLanguageFrom,
  SOURCE_LANGUAGE,
} from "./index.ts";

const requests = new AsyncLocalStorage<string>();

readLanguageFrom(() => requests.getStore() ?? SOURCE_LANGUAGE);

/** Everything inside `work`, also what it awaits, gets its texts in `language`. */
export const withLanguage = <T>(language: string, work: () => T): T => requests.run(language, work);

/** What a visitor chose, then what their browser asks for. Undefined when we have neither. */
export function requestedLanguage(headers: {
  cookie?: string | null;
  acceptLanguage?: string | null;
}): string | undefined {
  const cookie = new RegExp(`(?:^|;\\s*)${LANGUAGE_COOKIE}=([\\w-]+)`).exec(headers.cookie ?? "");
  const wanted = [cookie?.[1], ...parseAcceptLanguage(headers.acceptLanguage)];

  return pickLanguage(wanted, languageCodes());
}
