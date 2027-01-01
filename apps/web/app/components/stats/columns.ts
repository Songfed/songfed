import type { Statistics } from "~/lib/api/client";

/** The choices above the chart, in days. Whole weeks for the longest, because it has a column a week. */
export const RANGES = [7, 30, 90, 364] as const;
export type Range = (typeof RANGES)[number];

export const readRange = (value: string | null): Range =>
  RANGES.find((days) => String(days) === value) ?? 30;

export interface Column {
  from: string;
  to: string;
  plays: number;
  /** Before the server counted by day, so nobody knows how many there were. */
  unknown: boolean;
  /** Today is in it, so more plays can come. */
  open: boolean;
}

/** One column a day, or a week when there would be too many to see. */
export function columnsOf({ days, since }: Pick<Statistics, "days" | "since">): Column[] {
  const size = days.length > 100 ? 7 : 1;
  const columns: Column[] = [];

  for (let i = 0; i < days.length; i += size) {
    const part = days.slice(i, i + size);
    const from = part[0]!.day;
    const to = part.at(-1)!.day;

    columns.push({
      // Counting may have begun in the middle of a week.
      from: from < since && since <= to ? since : from,
      to,
      plays: part.reduce((sum, { plays }) => sum + plays, 0),
      unknown: to < since,
      open: i + size >= days.length,
    });
  }

  return columns;
}

/** The top of the scale: a round number that the highest column fits under, with a whole half. */
export function scaleTop(highest: number): number {
  if (highest <= 1) {
    return 1;
  }

  const power = 10 ** Math.floor(Math.log10(highest));

  return [1, 1.5, 2, 3, 4, 5, 6, 8, 10]
    .map((n) => n * power)
    .find((top) => top >= highest && top % 2 === 0)!;
}

/** Which columns get a date below them: the last one, and others at even steps before it. */
export function labelled(count: number): number[] {
  const step = Math.max(1, Math.ceil(count / 7));
  const labels: number[] = [];

  for (let i = count - 1; i >= 0; i -= step) {
    labels.unshift(i);
  }

  return labels;
}
