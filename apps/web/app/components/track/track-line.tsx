import { Link } from "react-router";

import { Artwork } from "~/components/ui/artwork";
import { Byline } from "~/components/ui/byline";
import type { Track } from "~/lib/api/client";
import { trackArt } from "~/lib/cover";
import { cx } from "~/lib/cx";
import { clock, seconds } from "~/lib/format";
import { useTrackStatus } from "~/lib/player/store";

import { PlayButton } from "./play-button";
import { TrackActions } from "./track-actions";
import { Plays } from "./track-stats";

/** One row in a numbered list. */
export function TrackLine({
  track,
  index,
  list,
  source,
  children,
}: {
  track: Track;
  index: number;
  list: Track[];
  source: string;
  children?: React.ReactNode;
}) {
  const status = useTrackStatus(track.id);

  return (
    <li className={cx("line", status && "is-current")}>
      <span className="line-n">{index + 1}</span>
      <span className="line-art">
        <Artwork art={trackArt(track)} size={36} />
        <PlayButton track={track} list={list} source={source} size={28} />
      </span>
      <span className="line-text">
        <Byline user={track.user} server={false} />
        <Link to={track.path} className="line-title">
          {track.title}
        </Link>
      </span>
      <span className="line-plays mini-stats">
        <Plays n={track.counts.plays} />
      </span>
      <span className="line-time">{clock(seconds(track))}</span>
      {children ?? <TrackActions track={track} row />}
    </li>
  );
}
