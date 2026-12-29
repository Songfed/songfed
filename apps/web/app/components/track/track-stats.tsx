import { ChatCircle, Play } from "@phosphor-icons/react";
import { Link } from "react-router";

import type { Track } from "~/lib/api/client";
import { count } from "~/lib/format";
import { t } from "~/lib/i18n";

export const Plays = ({ n }: { n: number }) =>
  n > 0 && (
    <span title={t("counts.plays", { count: n })}>
      <Play weight="fill" aria-hidden="true" />
      <span aria-hidden="true">{count(n)}</span>
      <span className="sr">{t("counts.plays", { count: n })}</span>
    </span>
  );

export function TrackStats({ track }: { track: Track }) {
  return (
    <div className="stats">
      <Plays n={track.counts.plays} />
      {track.counts.comments > 0 && (
        <Link to={`${track.path}#comments`}>
          <ChatCircle weight="fill" aria-hidden="true" />
          <span aria-hidden="true">{count(track.counts.comments)}</span>
          <span className="sr">{t("counts.comments", { count: track.counts.comments })}</span>
        </Link>
      )}
    </div>
  );
}
