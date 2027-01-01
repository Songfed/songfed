import type { ReactNode } from "react";

import { TrackCard } from "~/components/track/track-card";
import type { Page, Track } from "~/lib/api/client";
import { usePages } from "~/lib/use-pages";

import { More } from "./more";
import type { Next } from "./next";

export function TrackGrid({
  first,
  next,
  source,
  empty,
}: {
  first: Page<Track>;
  next: Next<Track>;
  source: string;
  empty: ReactNode;
}) {
  const pages = usePages(first, next);

  if (!pages.items.length) {
    return empty;
  }

  return (
    <>
      <ul className="grid">
        {pages.items.map((t) => (
          <TrackCard key={t.id} track={t} list={pages.items} source={source} />
        ))}
      </ul>
      <More pages={pages} />
    </>
  );
}
