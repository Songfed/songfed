import { CaretDown, ShareFat } from "@phosphor-icons/react";
import { useEffect, useRef } from "react";
import { Link, useLocation } from "react-router";

import { Toasts } from "~/components/shell/toasts";
import { PlayError } from "~/components/track/play-error";
import { Artwork } from "~/components/ui/artwork";
import { Byline } from "~/components/ui/byline";
import { Waveform } from "~/components/waveform/waveform";
import type { Track } from "~/lib/api/client";
import { useShare } from "~/lib/copy";
import { trackArt } from "~/lib/cover";
import { t } from "~/lib/i18n";
import { usePlayer } from "~/lib/player/store";

import { LikeNow } from "./like-now";
import { QueueHeader, QueueItems } from "./queue-items";
import { Transport } from "./transport";

/** The phone's player: everything the desktop bar has, at a size for thumbs, with the queue below. */
export function FullPlayer({
  track,
  open,
  onClose,
}: {
  track: Track;
  open: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const list = usePlayer((s) => s.queue);
  const source = usePlayer((s) => s.source);
  const { share } = useShare();
  const { pathname } = useLocation();
  const close = useRef(onClose);

  close.current = onClose;
  useEffect(() => {
    const d = ref.current;

    if (!d) {
      return;
    }

    if (open && !d.open) {
      d.showModal();
    }

    if (!open && d.open) {
      d.close();
    }
  }, [open]);
  useEffect(() => close.current(), [pathname]);
  useEffect(() => {
    const wide = matchMedia("(min-width: 761px)");
    const leave = () => {
      if (wide.matches) {
        close.current();
      }
    };

    wide.addEventListener("change", leave);

    return () => wide.removeEventListener("change", leave);
  }, []);

  return (
    <dialog ref={ref} className="full" aria-label={t("player.now")} onClose={onClose}>
      {open && (
        <div className="full-in">
          <header>
            <button
              type="button"
              className="icon-btn"
              aria-label={t("player.close")}
              onClick={onClose}
            >
              <CaretDown weight="bold" />
            </button>
            {track.visibility !== "private" && (
              <button
                type="button"
                className="icon-btn"
                aria-label={t("common.share")}
                onClick={() => share(track.path, track.title)}
              >
                <ShareFat weight="fill" />
              </button>
            )}
          </header>
          <Link
            to={track.path}
            tabIndex={-1}
            aria-hidden="true"
            className="full-art"
            onClick={onClose}
          >
            <Artwork art={trackArt(track)} eager />
          </Link>
          <div className="full-title">
            <div>
              <Link to={track.path} className="full-name" onClick={onClose}>
                {track.title}
              </Link>
              <Byline user={track.user} />
            </div>
            <LikeNow track={track} />
          </div>
          <Waveform key={track.id} track={track} list={list} source={source ?? undefined} />
          <PlayError track={track} />
          <Transport full />
          <section className="full-queue" aria-label={t("player.queue")}>
            <QueueHeader />
            <QueueItems />
          </section>
          <Toasts />
        </div>
      )}
    </dialog>
  );
}
