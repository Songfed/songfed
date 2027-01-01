import { currentLanguage, t } from "@app/i18n";

import type { Column } from "./columns";

const format = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(currentLanguage(), { ...options, timeZone: "UTC" });
const date = (day: string) => new Date(`${day}T00:00:00Z`);

/** "3 Dec". The server counts days in UTC, so they are never moved to the visitor's time zone. */
export const shortDay = (day: string) =>
  format({ day: "numeric", month: "short" }).format(date(day));

/** "3 December 2026" */
export const longDay = (day: string) => format({ dateStyle: "long" }).format(date(day));

const mediumDay = (day: string) => format({ dateStyle: "medium" }).format(date(day));

/**
 * "3 Dec – 9 Dec 2026", or one date when both are the same day. Not `formatRange`: Node and
 * browsers put different spaces around the dash, and then React draws the page a second time.
 */
export function daySpan(from: string, to: string) {
  if (from === to) {
    return mediumDay(to);
  }

  const sameYear = from.slice(0, 4) === to.slice(0, 4);

  return `${sameYear ? shortDay(from) : mediumDay(from)} – ${mediumDay(to)}`;
}

/** What a column stands for. The last one isn't over yet. */
export function columnName({ from, to, open }: Column) {
  if (!open) {
    return daySpan(from, to);
  }

  return from === to ? t("stats.today") : t("stats.soFar", { days: daySpan(from, to) });
}
