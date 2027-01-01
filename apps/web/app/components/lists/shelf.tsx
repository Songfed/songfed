import { CaretLeft, CaretRight } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";

import { TrackCard } from "~/components/track/track-card";
import type { Track } from "~/lib/api/client";
import { cx } from "~/lib/cx";
import { t } from "~/lib/i18n";

export function Shelf({
  title,
  to,
  tracks,
  source,
}: {
  title: string;
  to?: string;
  tracks: Track[];
  source: string;
}) {
  const row = useRef<HTMLUListElement>(null);
  const [ends, setEnds] = useState({ start: true, end: true });

  useEffect(() => {
    const el = row.current;

    if (!el) {
      return;
    }

    const check = () =>
      setEnds({
        start: el.scrollLeft < 4,
        end: el.scrollLeft + el.clientWidth > el.scrollWidth - 4,
      });

    check();
    el.addEventListener("scroll", check, { passive: true });
    const ro = new ResizeObserver(check);

    ro.observe(el);

    return () => {
      el.removeEventListener("scroll", check);
      ro.disconnect();
    };
  }, [tracks.length]);

  if (!tracks.length) {
    return null;
  }

  const by = (dir: 1 | -1) =>
    row.current?.scrollBy({
      left: dir * row.current.clientWidth * 0.85,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });

  return (
    <section className="shelf">
      <header>
        <h2>{title}</h2>
        <span className={cx("shelf-nav", ends.start && ends.end && "is-idle")}>
          <button
            type="button"
            className="icon-btn"
            aria-label={t("lists.back", { title })}
            disabled={ends.start}
            onClick={() => by(-1)}
          >
            <CaretLeft weight="bold" />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label={t("lists.forward", { title })}
            disabled={ends.end}
            onClick={() => by(1)}
          >
            <CaretRight weight="bold" />
          </button>
        </span>
        {to && <Link to={to}>{t("common.viewAll")}</Link>}
      </header>
      <ul ref={row} className="shelf-row" tabIndex={0} aria-label={title}>
        {tracks.map((t) => (
          <TrackCard key={t.id} track={t} list={tracks} source={source} />
        ))}
      </ul>
    </section>
  );
}
