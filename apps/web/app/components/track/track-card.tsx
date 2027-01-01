import { Link } from "react-router";

import { Artwork } from "~/components/ui/artwork";
import { Byline } from "~/components/ui/byline";
import type { Track } from "~/lib/api/client";
import { trackArt } from "~/lib/cover";
import { cx } from "~/lib/cx";
import { useTrackStatus } from "~/lib/player/store";

import { PlayButton } from "./play-button";

/** Artwork-first card for shelves. */
export function TrackCard({
  track,
  list,
  source,
}: {
  track: Track;
  list: Track[];
  source: string;
}) {
  const status = useTrackStatus(track.id);

  return (
    <li className={cx("card", status && "is-current")}>
      <div className="card-art">
        <Link to={track.path} tabIndex={-1} aria-hidden="true">
          <Artwork art={trackArt(track)} />
        </Link>
        <PlayButton track={track} list={list} source={source} size={52} />
      </div>
      <Link to={track.path} className="card-title">
        {track.title}
      </Link>
      <Byline user={track.user} />
    </li>
  );
}
