import type { Statistics } from "~/lib/api/client";
import { exact } from "~/lib/format";
import { t } from "~/lib/i18n";

import { columnsOf } from "./columns";
import { columnName } from "./day";

/** The chart as a table, newest first, for copying and for screen readers. */
export function PlaysNumbers({ stats }: { stats: Statistics }) {
  return (
    <details className="plays-numbers">
      <summary>{t("stats.asTable")}</summary>
      <div tabIndex={0} role="region" aria-label={t("stats.asTable")}>
        <table className="stats-table">
          <thead>
            <tr>
              <th scope="col">{t("stats.date")}</th>
              <th scope="col">{t("stats.playsColumn")}</th>
            </tr>
          </thead>
          <tbody>
            {columnsOf(stats)
              .reverse()
              .map((column) => (
                <tr key={column.from}>
                  <th scope="row">{columnName(column)}</th>
                  <td>{column.unknown ? t("stats.unknown") : exact(column.plays)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
