import { Heart } from "@phosphor-icons/react";
import { Link } from "react-router";

import { Artwork } from "~/components/ui/artwork";
import { Byline } from "~/components/ui/byline";
import type { Track } from "~/lib/api/client";
import { trackArt } from "~/lib/cover";
import { count } from "~/lib/format";
import { t } from "~/lib/i18n";

import { PlayButton } from "./play-button";
import { Plays } from "./track-stats";

/** Sidebar row: small artwork, title, counts. */
export function TrackMini({
  track,
  list,
  source,
}: {
  track: Track;
  list: Track[];
  source: string;
}) {
  return (
    <li className="mini">
      <span className="mini-art">
        <Artwork art={trackArt(track)} size={48} />
        <PlayButton track={track} list={list} source={source} size={28} />
      </span>
      <span className="mini-text">
        <Byline user={track.user} />
        <Link to={track.path} className="mini-title">
          {track.title}
        </Link>
        <span className="mini-stats">
          <Plays n={track.counts.plays} />
          <span>
            <Heart weight="fill" aria-hidden="true" />
            <span aria-hidden="true">{count(track.counts.likes)}</span>
            <span className="sr">{t("counts.likes", { count: track.counts.likes })}</span>
          </span>
        </span>
      </span>
    </li>
  );
}
