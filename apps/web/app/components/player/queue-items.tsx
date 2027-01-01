import { X } from "@phosphor-icons/react";
import { useNavigate } from "react-router";

import { Artwork } from "~/components/ui/artwork";
import { Button } from "~/components/ui/button";
import { trackArt } from "~/lib/cover";
import { cx } from "~/lib/cx";
import { clock, seconds, spoken } from "~/lib/format";
import { t } from "~/lib/i18n";
import { player, usePlayer } from "~/lib/player/store";

export function QueueHeader({ onClose }: { onClose?: () => void }) {
  const more = usePlayer((s) => s.index < s.queue.length - 1);

  return (
    <header>
      <h2>{t("player.next")}</h2>
      {more && (
        <Button size="sm" onClick={() => player.clearUpcoming()}>
          {t("player.clear")}
        </Button>
      )}
      {onClose && (
        <button
          type="button"
          className="icon-btn"
          aria-label={t("player.closeQueue")}
          onClick={onClose}
        >
          <X weight="bold" />
        </button>
      )}
    </header>
  );
}

export function QueueItems() {
  const queue = usePlayer((s) => s.queue);
  const index = usePlayer((s) => s.index);
  const navigate = useNavigate();

  return (
    <ol>
      {queue.map((track, i) => (
        <li
          key={`${track.id}-${i}`}
          className={cx(i === index && "is-current", i < index && "is-past")}
        >
          <button
            type="button"
            className="queue-pick"
            aria-current={i === index || undefined}
            aria-label={t("player.playItem", {
              title: track.title,
              artist: track.user.displayName,
              duration: spoken(seconds(track)),
            })}
            onClick={() => player.jump(i)}
            onDoubleClick={() => navigate(track.path)}
          >
            <Artwork art={trackArt(track)} size={36} />
            <span>
              <small>{track.user.displayName}</small>
              <b>{track.title}</b>
            </span>
            <time>{clock(seconds(track))}</time>
          </button>
          {i !== index ? (
            <button
              type="button"
              className="icon-btn"
              aria-label={t("common.remove", { title: track.title })}
              title={t("player.remove")}
              onClick={() => player.remove(i)}
            >
              <X />
            </button>
          ) : (
            <span />
          )}
        </li>
      ))}
    </ol>
  );
}
