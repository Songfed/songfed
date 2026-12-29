import type { Texts } from "@app/i18n";

type ErrorKey = Exclude<keyof Texts["errors"], "notFound" | "processing">;

/** A message in a schema is a key of the language files. The server puts the text in its place. */
export const text = (key: `errors.${ErrorKey}`): string => key;
