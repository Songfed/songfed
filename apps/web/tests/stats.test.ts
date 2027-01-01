import { describe, expect, it } from "vitest";

import { columnsOf, labelled, readRange, scaleTop } from "~/components/stats/columns";

const days = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    day: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
    plays: 1,
  }));

describe("the columns of the plays chart", () => {
  it("are days, and whole weeks for a year", () => {
    expect(columnsOf({ days: days(90), since: "2026-01-01" })).toHaveLength(90);
    const weeks = columnsOf({ days: days(364), since: "2026-01-01" });

    expect(weeks).toHaveLength(52);
    expect(weeks.every(({ plays }) => plays === 7)).toBe(true);
    expect(weeks[0]).toMatchObject({ from: "2026-01-01", to: "2026-01-07" });
  });

  it("are unknown only before the server began to count", () => {
    const columns = columnsOf({ days: days(3), since: "2026-01-02" });

    expect(columns.map(({ unknown }) => unknown)).toEqual([true, false, false]);
    expect(columns.map(({ open }) => open)).toEqual([false, false, true]);
    const weeks = columnsOf({ days: days(364), since: "2026-01-10" });

    expect(weeks.slice(0, 3).map(({ from, unknown }) => [from, unknown])).toEqual([
      ["2026-01-01", true],
      ["2026-01-10", false],
      ["2026-01-15", false],
    ]);
  });

  it("stand under a round number", () => {
    expect([0, 1, 2, 3, 9, 10, 11, 103, 950, 1001].map(scaleTop)).toEqual([
      1, 1, 2, 4, 10, 10, 20, 150, 1000, 1500,
    ]);
  });

  it("have at most seven dates, always with the last", () => {
    for (const count of [7, 30, 52, 90]) {
      const labels = labelled(count);

      expect(labels.length).toBeLessThanOrEqual(7);
      expect(labels.at(-1)).toBe(count - 1);
    }
  });

  it("follow only the ranges on offer", () => {
    expect([null, "7", "8", "x"].map(readRange)).toEqual([30, 7, 30, 30]);
  });
});
