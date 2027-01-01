import { useState } from "react";

import type { Track } from "~/lib/api/client";
import { clock, seconds, spoken } from "~/lib/format";
import { t } from "~/lib/i18n";
import { player, usePlayerTime } from "~/lib/player/store";

export function Seek({ track }: { track: Track }) {
  const { current, duration: known, buffered } = usePlayerTime((t) => t);
  const duration = known || seconds(track);
  const [drag, setDrag] = useState<number | null>(null);
  const value = drag ?? current;

  return (
    <div
      className="seek"
      style={{
        ["--p" as string]: `${duration ? (value / duration) * 100 : 0}%`,
        ["--b" as string]: `${duration ? (buffered / duration) * 100 : 0}%`,
      }}
    >
      <span className="seek-now" aria-hidden="true">
        {clock(value)}
      </span>
      <input
        type="range"
        min={0}
        max={Math.max(1, Math.floor(duration))}
        step={1}
        value={Math.floor(value)}
        aria-label={t("player.position")}
        aria-valuetext={t("player.time", { position: spoken(value), duration: spoken(duration) })}
        onChange={(e) => {
          const v = Number(e.target.value);

          if (drag === null) {
            player.seek(v);
          } else {
            setDrag(v);
          }
        }}
        onPointerDown={(e) => {
          if (e.button === 0) {
            setDrag(current);
          }
        }}
        onPointerUp={(e) => {
          if (drag !== null) {
            player.seek(Number(e.currentTarget.value));
          }

          setDrag(null);
        }}
        onPointerCancel={() => setDrag(null)}
      />
      <span className="seek-total" aria-hidden="true">
        {clock(duration)}
      </span>
    </div>
  );
}
