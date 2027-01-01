import type { ReactNode } from "react";

import { PlaylistCard } from "~/components/playlist/playlist-card";
import type { Page, Playlist } from "~/lib/api/client";
import { usePages } from "~/lib/use-pages";

import { More } from "./more";
import type { Next } from "./next";

export function PlaylistGrid({
  first,
  next,
  empty,
}: {
  first: Page<Playlist>;
  next: Next<Playlist>;
  empty: ReactNode;
}) {
  const pages = usePages(first, next);

  if (!pages.items.length) {
    return empty;
  }

  return (
    <>
      <ul className="grid">
        {pages.items.map((p) => (
          <PlaylistCard key={p.id} playlist={p} />
        ))}
      </ul>
      <More pages={pages} />
    </>
  );
}
