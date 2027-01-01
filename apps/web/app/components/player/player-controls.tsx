import { Queue } from "@phosphor-icons/react";
import { useRef, useState } from "react";

import type { Track } from "~/lib/api/client";
import { cx } from "~/lib/cx";
import { t } from "~/lib/i18n";

import { FullPlayer } from "./full-player";
import { NowPlaying } from "./now-playing";
import { QueuePanel } from "./queue-panel";
import { Seek } from "./seek";
import { Transport } from "./transport";
import { Volume } from "./volume";

export function PlayerControls({ track }: { track: Track }) {
  const [queue, setQueue] = useState(false);
  const [full, setFull] = useState(false);
  const queueButton = useRef<HTMLButtonElement>(null);
  const closeQueue = (back: boolean) => {
    setQueue(false);

    if (back) {
      queueButton.current?.focus();
    }
  };

  return (
    <section className="player" aria-label={t("player.label")}>
      <Seek track={track} />
      <div className="player-in">
        <Transport />
        <Volume />
        <NowPlaying track={track} onOpen={() => setFull(true)} />
        <button
          ref={queueButton}
          type="button"
          className={cx("icon-btn wide-only", queue && "is-on")}
          aria-label={t("player.queue")}
          title={t("player.queue")}
          aria-expanded={queue}
          onClick={() => setQueue((o) => !o)}
        >
          <Queue weight="bold" />
        </button>
      </div>
      {queue && <QueuePanel button={queueButton} onClose={closeQueue} />}
      <FullPlayer track={track} open={full} onClose={() => setFull(false)} />
    </section>
  );
}
