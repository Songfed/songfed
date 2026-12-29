import { requestedLanguage } from "@app/i18n/node";
import type { Context } from "hono";

import type { App } from "../app.ts";
import { getSettings } from "./settings.ts";

/** The visitor's own choice, then their browser's language, then the server's. */
export const languageOf = async (app: App, c: Context): Promise<string> =>
  requestedLanguage({
    cookie: c.req.header("cookie"),
    acceptLanguage: c.req.header("accept-language"),
  }) ?? (await getSettings(app)).language;
