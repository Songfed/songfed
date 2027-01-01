import { createInstance, type ParseKeys } from "i18next";

import en from "../locales/en.json" with { type: "json" };

declare module "i18next" {
  interface CustomTypeOptions {
    nsSeparator: false;
    resources: { translation: typeof en };
  }
}

/** Every text is written in this language first, and shown in it until it is translated. */
export const SOURCE_LANGUAGE = "en";

export type Texts = typeof en;
export type Translate = (key: TextKey, values?: Record<string, string | number>) => string;
export type TextKey = ParseKeys;

const i18n = createInstance();

void i18n.init({
  fallbackLng: SOURCE_LANGUAGE,
  nsSeparator: false,
  // Translation tools leave a text that nobody has translated yet empty.
  returnEmptyString: false,
  initAsync: false,
  // React and the templates that write HTML escape values themselves.
  interpolation: { escapeValue: false },
  resources: { [SOURCE_LANGUAGE]: { translation: en } },
});
/** `{{count, short}}` writes 1,234 and 12.3K the way the language does. */
i18n.services.formatter?.add("short", (value, language) =>
  formatCount(Number(value), language ?? SOURCE_LANGUAGE),
);

const codes = [SOURCE_LANGUAGE];

/** The languages there are texts for. */
export const languageCodes = (): readonly string[] => codes;

export function addLanguage(code: string, texts: object) {
  if (!codes.includes(code)) {
    codes.push(code);
  }

  i18n.addResourceBundle(code, "translation", texts);
}

let source = () => SOURCE_LANGUAGE;

/** The browser has one language. A server has one per request (see request.ts). */
export function readLanguageFrom(read: () => string) {
  source = read;
}

/** The language that `t` answers in right now. */
export const currentLanguage = () => source();

/** A `t` for one fixed language, such as the language of the person who gets an email. */
export const translator =
  (language: string): Translate =>
  (key, values = {}) =>
    i18n.t(key, { ...values, lng: language });

/**
 * The text for a key in the current language. Call it while something is
 * shown or sent, never at the top of a module: there is no visitor then.
 */
export const t: Translate = (key, values) => translator(source())(key, values);

export function formatCount(n: number, language = source()) {
  const options: Intl.NumberFormatOptions =
    n < 10_000 ? {} : { notation: "compact", maximumFractionDigits: 1 };

  return new Intl.NumberFormat(language, options).format(n);
}

export {
  directionOf,
  LANGUAGE_COOKIE,
  languageName,
  parseAcceptLanguage,
  pickLanguage,
} from "./choose.ts";
