import { useState } from "react";
import { Link } from "react-router";

import { PrivacyBadge } from "~/components/track/privacy-badge";
import { Artwork } from "~/components/ui/artwork";
import { Byline } from "~/components/ui/byline";
import { PlayIcon } from "~/components/ui/play-icon";
import { api, type Playlist } from "~/lib/api/client";
import { playlistArt } from "~/lib/cover";
import { cx } from "~/lib/cx";
import { t } from "~/lib/i18n";
import { player, usePlayer } from "~/lib/player/store";
import { toast, toastError } from "~/lib/toast";

/** Lists carry no tracks, so the first press fetches them. */
export function PlaylistCard({ playlist }: { playlist: Playlist }) {
  const status = usePlayer((s) => (s.source === playlist.path ? s.status : null));
  const [loading, setLoading] = useState(false);
  const on = status === "playing" || status === "loading";
  const play = async () => {
    if (status) {
      return player.toggle();
    }

    setLoading(true);

    try {
      const { tracks } = await api.getPlaylist({ params: { id: playlist.id } });
      const first = tracks.find((t) => t.state === "ready");

      if (first) {
        player.play(first, tracks, playlist.path);
      } else {
        toast(t("playlist.nothingPlayable"));
      }
    } catch (err) {
      toastError(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <li className={cx("card", status && "is-current")}>
      <div className="card-art">
        <Link to={playlist.path} tabIndex={-1} aria-hidden="true">
          <Artwork art={playlistArt(playlist)} />
        </Link>
        {playlist.trackCount > 0 && (
          <button
            type="button"
            className={cx("play", loading && "is-loading")}
            style={{ width: 52, height: 52, fontSize: 23 }}
            aria-label={t(on ? "track.pauseNamed" : "track.playNamed", { title: playlist.title })}
            onClick={play}
          >
            <PlayIcon loading={loading} playing={on} />
          </button>
        )}
      </div>
      <Link to={playlist.path} className="card-title">
        {playlist.title}
      </Link>
      <Byline user={playlist.user} />
      <span className="card-note">
        {t("counts.tracks", { count: playlist.trackCount })}
        {playlist.visibility !== "public" && <PrivacyBadge value={playlist.visibility} />}
      </span>
    </li>
  );
}
