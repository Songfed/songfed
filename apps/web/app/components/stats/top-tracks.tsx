import { ChartBar } from "@phosphor-icons/react";
import { Link } from "react-router";

import { PrivacyBadge } from "~/components/track/privacy-badge";
import { Artwork } from "~/components/ui/artwork";
import type { Statistics } from "~/lib/api/client";
import { trackArt } from "~/lib/cover";
import { exact } from "~/lib/format";
import { t } from "~/lib/i18n";

type Row = Statistics["tracks"][number];

/** The tracks by plays in the chosen days, next to their totals. Each opens its own statistics. */
export function TopTracks({
  tracks,
  range,
  linkTo,
}: {
  tracks: Row[];
  /** The chosen days in words. */
  range: string;
  linkTo: (id: string) => string;
}) {
  return (
    <table className="stats-table top-tracks">
      <thead>
        <tr>
          <th scope="col" rowSpan={2}>
            {t("track.label")}
          </th>
          <th scope="col" rowSpan={2}>
            {t("stats.playsIn", { range })}
          </th>
          <th scope="colgroup" colSpan={4}>
            {t("stats.allTime")}
          </th>
        </tr>
        <tr>
          <th scope="col">{t("stats.playsColumn")}</th>
          <th scope="col" className="is-extra">
            {t("stats.likes")}
          </th>
          <th scope="col" className="is-extra">
            {t("stats.reposts")}
          </th>
          <th scope="col" className="is-extra">
            {t("stats.comments")}
          </th>
        </tr>
      </thead>
      <tbody>
        {tracks.map(({ plays, track }) => (
          <tr key={track.id}>
            <th scope="row">
              <Link
                to={linkTo(track.id)}
                className="top-track"
                aria-label={t("stats.ofTrack", { title: track.title })}
              >
                <Artwork art={trackArt(track)} size={36} />
                <span>{track.title}</span>
                <ChartBar aria-hidden="true" />
              </Link>
              <PrivacyBadge value={track.visibility} />
            </th>
            <td className="is-main">{exact(plays)}</td>
            <td>{exact(track.counts.plays)}</td>
            <td className="is-extra">{exact(track.counts.likes)}</td>
            <td className="is-extra">{exact(track.counts.reposts)}</td>
            <td className="is-extra">{exact(track.counts.comments)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
