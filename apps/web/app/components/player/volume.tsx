import { SpeakerHigh, SpeakerLow, SpeakerX } from "@phosphor-icons/react";

import { t } from "~/lib/i18n";
import { player, usePlayer } from "~/lib/player/store";

function VolumeIcon({ level }: { level: number }) {
  if (level === 0) {
    return <SpeakerX weight="fill" />;
  }

  if (level < 0.5) {
    return <SpeakerLow weight="fill" />;
  }

  return <SpeakerHigh weight="fill" />;
}

export function Volume() {
  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  const level = muted ? 0 : volume;

  return (
    <div className="volume wide-only" style={{ ["--p" as string]: `${level * 100}%` }}>
      <button
        type="button"
        className="icon-btn"
        aria-label={muted ? t("player.unmute") : t("player.mute")}
        title={muted ? t("player.unmute") : t("player.mute")}
        onClick={() => player.mute()}
      >
        <VolumeIcon level={level} />
      </button>
      <input
        type="range"
        min={0}
        max={100}
        value={Math.round(level * 100)}
        aria-label={t("player.volume")}
        onChange={(e) => player.volume(Number(e.target.value) / 100)}
      />
    </div>
  );
}
