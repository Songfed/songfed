import { PlayIcon } from "~/components/ui/play-icon";
import type { Track } from "~/lib/api/client";
import { cx } from "~/lib/cx";
import { t } from "~/lib/i18n";
import { player, useTrackStatus } from "~/lib/player/store";

export function PlayButton({
  track,
  list,
  source,
  size = 40,
}: {
  track: Track;
  list?: Track[];
  source?: string;
  size?: number;
}) {
  const status = useTrackStatus(track.id);
  const on = status === "playing" || status === "loading";

  return (
    <button
      type="button"
      className={cx("play", status === "loading" && "is-loading")}
      style={{ width: size, height: size, fontSize: size * 0.45 }}
      disabled={track.state !== "ready"}
      aria-label={t(on ? "track.pauseNamed" : "track.playNamed", { title: track.title })}
      onClick={() => player.toggle(track, list, source)}
    >
      <PlayIcon loading={status === "loading"} playing={on} />
    </button>
  );
}
