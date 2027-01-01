import type { ReactNode } from "react";

import { TrackPost } from "~/components/track/track-post";
import type { Page, Track } from "~/lib/api/client";
import { usePages } from "~/lib/use-pages";

import { More } from "./more";
import type { Next } from "./next";

export function TrackList({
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
      <div className="posts">
        {pages.items.map((t) => (
          <TrackPost key={t.id} track={t} list={pages.items} source={source} />
        ))}
      </div>
      <More pages={pages} />
    </>
  );
}
