import type { Statistics } from "~/lib/api/client";
import { exact } from "~/lib/format";
import { t } from "~/lib/i18n";

/** What one track has collected since it was published. */
export function TrackTotals({ counts }: Pick<Statistics["tracks"][number]["track"], "counts">) {
  const rows = [
    [t("stats.playsColumn"), counts.plays],
    [t("stats.likes"), counts.likes],
    [t("stats.reposts"), counts.reposts],
    [t("stats.comments"), counts.comments],
  ] as const;

  return (
    <dl className="track-totals">
      {rows.map(([name, n]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{exact(n)}</dd>
        </div>
      ))}
    </dl>
  );
}
