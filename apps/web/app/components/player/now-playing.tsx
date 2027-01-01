import { ArrowClockwise } from "@phosphor-icons/react";
import { Link } from "react-router";

import { Artwork } from "~/components/ui/artwork";
import { Byline } from "~/components/ui/byline";
import type { Track } from "~/lib/api/client";
import { trackArt } from "~/lib/cover";
import { t } from "~/lib/i18n";
import { player, usePlayer } from "~/lib/player/store";

import { LikeNow } from "./like-now";

export function NowPlaying({ track, onOpen }: { track: Track; onOpen: () => void }) {
  const error = usePlayer((s) => s.error);

  return (
    <div className="now">
      <Link to={track.path} tabIndex={-1} aria-hidden="true">
        <Artwork art={trackArt(track)} size={36} />
      </Link>
      <div className="now-text">
        {error ? (
          <span className="now-error" role="alert">
            {error}
          </span>
        ) : (
          <Byline user={track.user} server={false} />
        )}
        <Link to={track.path} className="now-title">
          {track.title}
        </Link>
      </div>
      {/* On phones the whole strip opens the full player, where these links are easier to hit. */}
      <button type="button" className="now-open" aria-label={t("player.open")} onClick={onOpen} />
      {error && track.streamUrl ? (
        <button
          type="button"
          className="icon-btn"
          aria-label={t("common.tryAgain")}
          title={t("common.tryAgain")}
          onClick={() => player.toggle()}
        >
          <ArrowClockwise weight="bold" />
        </button>
      ) : (
        <LikeNow track={track} mark />
      )}
    </div>
  );
}
