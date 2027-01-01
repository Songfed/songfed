import { useEffect, useRef } from "react";
import { Link, useRevalidator } from "react-router";

import { FeedList } from "~/components/lists/feed-list";
import { Colophon } from "~/components/side/colophon";
import { PopularTags } from "~/components/side/popular-tags";
import { RecentPlays } from "~/components/side/recent-plays";
import { WhoToFollow } from "~/components/side/who-to-follow";
import { Empty } from "~/components/ui/empty";
import { api } from "~/lib/api/client";
import { load } from "~/lib/api/server";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";
import { useFollowed } from "~/lib/social";

import type { Route } from "./+types/feed";

export const loader = ({ request }: Route.LoaderArgs) =>
  load(request, async (a) => {
    const [feed, people, history] = await Promise.all([
      a.getFeed({ query: { limit: 15 } }),
      a.listSuggestedUsers({ query: { limit: 5 } }),
      a.getHistory({ query: { limit: 3 } }),
    ]);
    // With nobody left to suggest, the column offers other ways to more music.
    const tags = people.items.length
      ? []
      : (await a.listTrendingTags({ query: { limit: 12 } })).items.map((t) => t.tag);

    return { feed, people: people.items, history: history.items.map((h) => h.track), tags };
  });

export const meta: Route.MetaFunction = ({ matches }) =>
  pageMeta(rootOf(matches), { title: t("feed.title"), noindex: true });

export default function Feed({ loaderData: d }: Route.ComponentProps) {
  const { revalidate } = useRevalidator();
  const followed = useFollowed();
  const before = useRef(followed);
  const quiet = !d.feed.items.length;

  // The first follow should fill an empty feed right away. One that is being read stays as it is.
  useEffect(() => {
    if (followed !== before.current) {
      before.current = followed;

      if (quiet) {
        void revalidate();
      }
    }
  }, [followed, quiet, revalidate]);

  return (
    <div className="wrap split">
      <div className="main-col">
        <h1 className="page-title">{t("feed.heading")}</h1>
        <FeedList
          first={d.feed}
          next={(cursor) => api.getFeed({ query: { cursor, limit: 15 } })}
          source="/feed"
          empty={
            <Empty
              title={t("feed.empty")}
              action={
                <Link className="btn btn-solid btn-md" to="/">
                  {t("feed.find")}
                </Link>
              }
            >
              {t("feed.emptyText")}
            </Empty>
          }
        />
      </div>
      <aside className="side" aria-label={t("feed.suggestions")}>
        <WhoToFollow people={d.people} />
        <PopularTags tags={d.tags} />
        <RecentPlays tracks={d.history} />
        <Colophon />
      </aside>
    </div>
  );
}
