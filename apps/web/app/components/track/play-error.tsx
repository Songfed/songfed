import { ArrowClockwise, WarningCircle } from "@phosphor-icons/react";

import type { Track } from "~/lib/api/client";
import { safeUrl } from "~/lib/format";
import { t } from "~/lib/i18n";
import { player, usePlayer } from "~/lib/player/store";

/** Playback stopped: why, and what to do about it. Shows only for the track in the player. */
export function PlayError({ track }: { track: Track }) {
  const error = usePlayer((s) =>
    s.queue[s.index]?.id === track.id && s.status === "error" ? s.error : null,
  );
  const original = track.user.domain ? safeUrl(track.originalUrl) : null;

  if (!error) {
    return null;
  }

  return (
    <p className="play-error">
      <WarningCircle weight="fill" aria-hidden="true" />
      <span>{error}</span>
      {track.streamUrl && (
        <button type="button" className="text-btn" onClick={() => player.toggle()}>
          <ArrowClockwise weight="bold" aria-hidden="true" />
          {t("common.tryAgain")}
        </button>
      )}
      {original && (
        <a className="text-btn" href={original} target="_blank" rel="noopener noreferrer">
          {t("common.openOn", { server: track.user.domain! })}
        </a>
      )}
    </p>
  );
}
