import { addLanguage, SOURCE_LANGUAGE } from "@app/i18n";
import { requestedLanguage, withLanguage } from "@app/i18n/request";
import type { MiddlewareFunction } from "react-router";

import { serverApi } from "../api/server";

// Built in, so that this server needs no other files.
const files = import.meta.glob<{ default: object }>(
  ["../../../../../packages/i18n/locales/*.json", "!**/en.json"],
  { eager: true },
);

for (const [path, file] of Object.entries(files)) {
  addLanguage(/([\w-]+)\.json$/.exec(path)![1]!, file.default);
}

const KEEP_MS = 10_000;
let main: { language: string; until: number } | undefined;

/** The admin's choice. Asked for only when the visitor's language is unknown, and kept for a moment. */
async function mainLanguage(request: Request) {
  if (main && main.until > Date.now()) {
    return main.language;
  }

  try {
    const { language } = await serverApi(request).getInstance();

    main = { language, until: Date.now() + KEEP_MS };

    return language;
  } catch {
    return SOURCE_LANGUAGE; // The page itself reports that the server is away.
  }
}

/** Loads and draws the page in the visitor's language. */
export const inTheirLanguage: MiddlewareFunction<Response> = async ({ request }, next) => {
  const language =
    requestedLanguage({
      cookie: request.headers.get("cookie"),
      acceptLanguage: request.headers.get("accept-language"),
    }) ?? (await mainLanguage(request));

  return withLanguage(language, next);
};
