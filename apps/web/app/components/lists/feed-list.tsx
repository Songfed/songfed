import { type ReactNode, useMemo } from "react";

import { TrackPost } from "~/components/track/track-post";
import type { FeedItem, Page, User } from "~/lib/api/client";
import { usePages } from "~/lib/use-pages";

import { More } from "./more";
import type { Next } from "./next";

/** One entry for each track, where it first appears, with everybody who reposted it. */
export function byTrack(items: FeedItem[]) {
  const posts = new Map<string, { item: FeedItem; reposters: User[] }>();

  for (const item of items) {
    const known = posts.get(item.track.id);

    if (!known) {
      posts.set(item.track.id, { item, reposters: item.type === "repost" ? [item.actor] : [] });
    } else if (item.type === "repost" && !known.reposters.some((u) => u.id === item.actor.id)) {
      known.reposters.push(item.actor);
    }
  }

  return [...posts.values()];
}

export function FeedList({
  first,
  next,
  source,
  empty,
}: {
  first: Page<FeedItem>;
  next: Next<FeedItem>;
  source: string;
  empty: ReactNode;
}) {
  const pages = usePages(first, next);
  const posts = useMemo(() => byTrack(pages.items), [pages.items]);
  const tracks = useMemo(() => posts.map((p) => p.item.track), [posts]);

  if (!pages.items.length) {
    return empty;
  }

  return (
    <>
      <div className="posts">
        {posts.map(({ item, reposters }) => (
          <TrackPost
            key={item.id}
            track={item.track}
            item={item}
            reposters={reposters}
            list={tracks}
            source={source}
          />
        ))}
      </div>
      <More pages={pages} />
    </>
  );
}
