import type { PlaylistDetail, Track } from "~/lib/api/client";
import { cx } from "~/lib/cx";
import { clock, seconds } from "~/lib/format";
import { player, useTrackStatus } from "~/lib/player/store";

/** The tracks of an embedded playlist. A press on one plays it. */
export const EmbedTracks = ({ playlist }: { playlist: PlaylistDetail }) => (
  <ol className="embed-list">
    {playlist.tracks.map((track, i) => (
      <EmbedTrack key={track.id} track={track} index={i} playlist={playlist} />
    ))}
  </ol>
);

function EmbedTrack({
  track,
  index,
  playlist,
}: {
  track: Track;
  index: number;
  playlist: PlaylistDetail;
}) {
  const status = useTrackStatus(track.id);
  const on = status === "playing" || status === "loading";

  return (
    <li>
      <button
        type="button"
        className={cx("embed-track", status && "is-current")}
        aria-pressed={on}
        disabled={track.state !== "ready"}
        onClick={() => player.toggle(track, playlist.tracks, playlist.path)}
      >
        <span className="line-n">{index + 1}</span>
        <span className="embed-track-title">
          {track.user.id !== playlist.user.id && <span>{track.user.displayName}</span>}
          <b>{track.title}</b>
        </span>
        <span className="line-time">{clock(seconds(track))}</span>
      </button>
    </li>
  );
}
