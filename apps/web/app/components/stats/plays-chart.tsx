import { type KeyboardEvent, type PointerEvent, useState } from "react";

import type { Statistics } from "~/lib/api/client";
import { cx } from "~/lib/cx";
import { count } from "~/lib/format";
import { t } from "~/lib/i18n";

import { type Column, columnsOf, labelled, scaleTop } from "./columns";
import { columnName, shortDay } from "./day";

const valueText = (column: Column) =>
  column.unknown ? t("stats.unknown") : t("stats.plays", { count: column.plays });

const moves: Record<string, (at: number, last: number) => number> = {
  ArrowLeft: (at) => Math.max(0, at - 1),
  ArrowDown: (at) => Math.max(0, at - 1),
  ArrowRight: (at, last) => Math.min(last, at + 1),
  ArrowUp: (at, last) => Math.min(last, at + 1),
  Home: () => 0,
  End: (_, last) => last,
};

/** Plays per day as columns. Pointing at one, or moving with the arrow keys, tells its number. */
export function PlaysChart({ stats }: { stats: Statistics }) {
  const columns = columnsOf(stats);
  const last = columns.length - 1;
  const [picked, setPicked] = useState<number | null>(null);
  // The number of columns changes with the range.
  const shown = picked === null ? null : Math.min(picked, last);
  const top = scaleTop(Math.max(...columns.map((column) => column.plays)));
  const current = columns[shown ?? last]!;

  const point = (event: PointerEvent<HTMLDivElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const at = Math.floor(((event.clientX - left) / width) * columns.length);

    setPicked(Math.max(0, Math.min(last, at)));
  };
  const step = (event: KeyboardEvent) => {
    const move = moves[event.key];

    if (!move) {
      return;
    }

    event.preventDefault();
    setPicked(move(shown ?? last, last));
  };

  return (
    <div className="plays-chart">
      <div className="plays-scale" aria-hidden="true">
        {(top > 1 ? [top, top / 2, 0] : [top, 0]).map((n) => (
          <span key={n} style={{ bottom: `${(n / top) * 100}%` }}>
            {count(n)}
          </span>
        ))}
      </div>
      <div
        className="plays-columns"
        role="slider"
        tabIndex={0}
        aria-label={t("stats.chart")}
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={shown ?? last}
        aria-valuetext={`${columnName(current)}: ${valueText(current)}`}
        onPointerMove={point}
        onPointerDown={point}
        // After a drag there is no click, and only something with the focus notices a tap elsewhere.
        onPointerUp={(event) => event.currentTarget.focus({ preventScroll: true })}
        onPointerCancel={() => setPicked(null)}
        onPointerLeave={(event) => event.pointerType === "mouse" && setPicked(null)}
        onFocus={(event) =>
          event.currentTarget.matches(":focus-visible") && setPicked(shown ?? last)
        }
        onBlur={() => setPicked(null)}
        onKeyDown={step}
      >
        {columns.map((column, i) => (
          <span
            key={column.from}
            className={cx(column.unknown && "is-unknown", i === shown && "is-picked")}
          >
            {column.plays > 0 && <i style={{ height: `${(column.plays / top) * 100}%` }} />}
          </span>
        ))}
        {shown !== null && <Tip column={current} at={(shown + 0.5) / columns.length} />}
      </div>
      <Dates columns={columns} />
    </div>
  );
}

/** Slides along its own width, so it never leaves the chart at either end. */
const Tip = ({ column, at }: { column: Column; at: number }) => (
  <div
    className="plays-tip"
    style={{ left: `${at * 100}%`, transform: `translateX(-${at * 100}%)` }}
    aria-hidden="true"
  >
    <b>{valueText(column)}</b> {columnName(column)}
  </div>
);

function Dates({ columns }: { columns: Column[] }) {
  const last = columns.length - 1;

  return (
    <div className="plays-dates" aria-hidden="true">
      {labelled(columns.length)
        .reverse()
        .map((i, n) => (
          <span
            key={i}
            // Where dates don't fit next to each other, every second one goes, and then most.
            className={cx(n % 2 === 1 && "is-extra", n % 4 !== 0 && "is-rare")}
            style={
              i === last && last >= 7
                ? { right: 0 }
                : { left: `${((i + 0.5) / columns.length) * 100}%`, transform: "translateX(-50%)" }
            }
          >
            {shortDay(columns[i]!.to)}
          </span>
        ))}
    </div>
  );
}
