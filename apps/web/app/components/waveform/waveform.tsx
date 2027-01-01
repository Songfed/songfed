import { type KeyboardEvent, type MouseEvent, useMemo, useRef, useState } from "react";

import type { Comment, Track } from "~/lib/api/client";
import { cx } from "~/lib/cx";
import { clock, seconds, spoken } from "~/lib/format";
import { t } from "~/lib/i18n";
import { player, usePlayerTime, useTrackStatus } from "~/lib/player/store";

import { useWaveCanvas } from "./use-wave-canvas";
import { WaveComments } from "./wave-comments";

/** Seconds that each key moves. */
const keySteps: Record<string, number> = {
  ArrowRight: 5,
  ArrowUp: 5,
  ArrowLeft: -5,
  ArrowDown: -5,
  PageUp: 30,
  PageDown: -30,
};

/** Where in the waveform the pointer is, from 0 to 1. */
const pointedAt = (e: MouseEvent) => {
  const box = e.currentTarget.getBoundingClientRect();

  return Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
};

/** The sound of a track. Press or use the keyboard to move through it. */
export function Waveform({
  track,
  list,
  source,
  size = "md",
  comments,
  onPick,
}: {
  track: Track;
  list?: Track[];
  source?: string;
  size?: "md" | "hero";
  comments?: Comment[];
  /** Tells the comment box where the listener clicked. */
  onPick?: (seconds: number) => void;
}) {
  const active = useTrackStatus(track.id) !== null;
  const current = usePlayerTime((t) => (active ? t.current : 0));
  const measured = usePlayerTime((t) => (active ? t.duration : 0));
  const duration = measured || seconds(track);
  const disabled = track.state !== "ready" || !duration;

  const canvas = useRef<HTMLCanvasElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const peaks = useMemo(() => track.waveform?.map((v) => v / 100) ?? [], [track.waveform]);
  const progress = duration ? current / duration : 0;

  useWaveCanvas(canvas, { peaks, progress, hover }, size === "hero");

  const go = (to: number) => {
    onPick?.(to);

    if (active) {
      player.seek(to);
    } else {
      player.play(track, list, source ?? null, to);
    }
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const step = keySteps[e.key];

    if (step !== undefined) {
      e.stopPropagation();
      go(Math.max(0, current + step));
    } else if (e.key === "Home") {
      go(0);
    } else if (e.key === "Enter") {
      player.toggle(track, list, source);
    } else {
      return;
    }

    e.preventDefault();
  };

  return (
    <div className={cx("wave", `wave-${size}`, active && "is-active", disabled && "is-disabled")}>
      <div
        className="wave-hit"
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={t("player.seekIn", { title: track.title })}
        aria-disabled={disabled || undefined}
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(current)}
        aria-valuetext={t("player.time", { position: spoken(current), duration: spoken(duration) })}
        onKeyDown={disabled ? undefined : onKeyDown}
        onPointerMove={(e) => e.pointerType === "mouse" && !disabled && setHover(pointedAt(e))}
        onPointerLeave={() => setHover(null)}
        onClick={(e) => !disabled && go(pointedAt(e) * duration)}
      >
        <canvas ref={canvas} aria-hidden="true" />
        {active && <span className="wave-time wave-now">{clock(current)}</span>}
        {hover !== null && (
          <span
            className={cx("wave-time wave-point", hover > 0.5 && "is-late")}
            style={{ left: `${hover * 100}%` }}
            aria-hidden="true"
          >
            {clock(hover * duration)}
          </span>
        )}
        <span className="wave-time wave-total">{clock(duration)}</span>
      </div>
      {comments && <WaveComments comments={comments} duration={duration} current={current} />}
    </div>
  );
}
