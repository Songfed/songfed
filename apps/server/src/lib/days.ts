const DAY_MS = 24 * 3_600_000;

/** Such as `2026-12-31`. Days are in UTC, so they are the same for everyone. */
export const utcDay = (date: Date) => date.toISOString().slice(0, 10);

/** The last `count` days, oldest first. The last one is `today`. */
export const daysUntil = (today: Date, count: number) =>
  Array.from({ length: count }, (_, i) =>
    utcDay(new Date(today.getTime() - (count - 1 - i) * DAY_MS)),
  );
