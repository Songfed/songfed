import { Repeat, RepeatOnce, Shuffle, SkipBack, SkipForward } from "@phosphor-icons/react";

import { PlayIcon } from "~/components/ui/play-icon";
import { cx } from "~/lib/cx";
import { t } from "~/lib/i18n";
import { player, usePlayer } from "~/lib/player/store";

export function Transport({ full }: { full?: boolean }) {
  const status = usePlayer((s) => s.status);
  const repeat = usePlayer((s) => s.repeat);
  const shuffle = usePlayer((s) => s.shuffle);
  const on = status === "playing" || status === "loading";

  return (
    <div className="transport">
      <button
        type="button"
        className="icon-btn"
        aria-label={t("player.previousTrack")}
        title={t("player.previousTrack")}
        onClick={() => player.previous()}
      >
        <SkipBack weight="fill" />
      </button>
      <button
        type="button"
        className="icon-btn transport-play"
        aria-label={on ? t("player.pause") : t("player.play")}
        title={on ? t("player.pause") : t("player.play")}
        onClick={() => player.toggle()}
      >
        <PlayIcon loading={status === "loading"} playing={on} spinClassName="spin" />
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-label={t("player.nextTrack")}
        title={t("player.nextTrack")}
        onClick={() => player.next()}
      >
        <SkipForward weight="fill" />
      </button>
      <button
        type="button"
        className={cx("icon-btn", !full && "wide-only", shuffle && "is-on")}
        aria-label={t("player.shuffle")}
        title={t("player.shuffle")}
        aria-pressed={shuffle}
        onClick={() => player.toggleShuffle()}
      >
        <Shuffle weight="bold" />
      </button>
      <button
        type="button"
        className={cx("icon-btn", !full && "wide-only", repeat !== "off" && "is-on")}
        aria-label={t(`player.repeat.${repeat}`)}
        title={t(`player.repeat.${repeat}`)}
        onClick={() => player.cycleRepeat()}
      >
        {repeat === "one" ? <RepeatOnce weight="bold" /> : <Repeat weight="bold" />}
      </button>
    </div>
  );
}
