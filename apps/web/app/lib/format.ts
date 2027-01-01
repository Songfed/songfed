import { currentLanguage, formatCount, t } from "@app/i18n";

export const count = (n: number) => formatCount(n);

/** Every digit, for tables where people compare numbers. */
export const exact = (n: number) => new Intl.NumberFormat(currentLanguage()).format(n);

/** 0.428 -> "42%". It never says 100% too early. */
export const percent = (fraction: number) =>
  new Intl.NumberFormat(currentLanguage(), { style: "percent" }).format(
    Math.floor(fraction * 100) / 100,
  );

/** 75 -> "1:15", 3671 -> "1:01:11" */
export function clock(seconds: number): string {
  const s = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");

  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** "3 minutes", "250 MB": the browser knows these words and their order in every language. */
const measure = (n: number, unit: string, unitDisplay: "long" | "short", digits = 0) =>
  new Intl.NumberFormat(currentLanguage(), {
    style: "unit",
    unit,
    unitDisplay,
    maximumFractionDigits: digits,
  }).format(n);

/** Spoken duration for screen readers. */
export function spoken(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;

  return [m ? measure(m, "minute", "long") : "", r || !m ? measure(r, "second", "long") : ""]
    .filter(Boolean)
    .join(" ");
}

/** A limit in words: "6 hours", "90 minutes". */
export const lasting = (seconds: number) =>
  seconds >= 3600 && seconds % 3600 === 0
    ? measure(seconds / 3600, "hour", "long")
    : measure(Math.round(seconds / 60), "minute", "long");

const steps: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31_536_000],
  ["month", 2_592_000],
  ["week", 604_800],
  ["day", 86_400],
  ["hour", 3600],
  ["minute", 60],
];

export function ago(iso: string, now = Date.now()): string {
  const diff = (new Date(iso).getTime() - now) / 1000;

  for (const [unit, size] of steps) {
    if (Math.abs(diff) >= size) {
      return new Intl.RelativeTimeFormat(currentLanguage(), { numeric: "auto" }).format(
        Math.trunc(diff / size),
        unit,
      );
    }
  }

  return t("time.justNow");
}

export function bytes(n: number): string {
  if (n >= 1024 ** 3) {
    return measure(n / 1024 ** 3, "gigabyte", "short", 1);
  }

  if (n >= 1024 ** 2) {
    return measure(n / 1024 ** 2, "megabyte", "short");
  }

  return measure(Math.max(1, n / 1024), "kilobyte", "short");
}

export const tagPath = (tag: string) => `/tags/${encodeURIComponent(tag)}`;

/** Only http(s) links from remote servers are ever rendered as links. */
export function safeUrl(url: string | null | undefined): string | null {
  if (!url) {
    return null;
  }

  try {
    const u = new URL(url);

    return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
  } catch {
    return null;
  }
}

export const seconds = (t: { durationMs: number | null }) => (t.durationMs ?? 0) / 1000;
export const when = (t: { publishedAt: string | null; createdAt: string }) =>
  t.publishedAt ?? t.createdAt;

/** The names of the Creative Commons licenses are the same in every language. */
const licenses: Record<string, string> = {
  "cc-by": "CC BY",
  "cc-by-sa": "CC BY-SA",
  "cc-by-nc": "CC BY-NC",
  "cc-by-nc-sa": "CC BY-NC-SA",
  "cc-by-nd": "CC BY-ND",
  "cc-by-nc-nd": "CC BY-NC-ND",
};

export function licenseLabel(l: string) {
  if (l === "all-rights-reserved") {
    return t("license.allRightsReserved");
  }

  if (l === "cc0") {
    return t("license.publicDomain");
  }

  return licenses[l] ?? l;
}
export const licenseOptions = () =>
  ["all-rights-reserved", "cc0", ...Object.keys(licenses)].map((value) => ({
    value,
    label: licenseLabel(value),
  }));
export function licenseUrl(license: string): string | null {
  if (license === "cc0") {
    return "https://creativecommons.org/publicdomain/zero/1.0/";
  }

  if (!license.startsWith("cc-")) {
    return null;
  }

  return `https://creativecommons.org/licenses/${license.slice(3)}/4.0/`;
}

/** Such as "1 January 2027". The same day for everyone, so that the server and the browser agree. */
export const longDate = (iso: string) =>
  new Intl.DateTimeFormat(currentLanguage(), { dateStyle: "long", timeZone: "UTC" }).format(
    new Date(iso),
  );
