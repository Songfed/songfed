import { Link } from "react-router";

import { Welcome } from "~/components/home/welcome";
import { Shelf } from "~/components/lists/shelf";
import { Colophon } from "~/components/side/colophon";
import { PopularTags } from "~/components/side/popular-tags";
import { RecentPlays } from "~/components/side/recent-plays";
import { WhoToFollow } from "~/components/side/who-to-follow";
import { Empty } from "~/components/ui/empty";
import { load } from "~/lib/api/server";
import { tagPath } from "~/lib/format";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";
import { useInstance, useMe } from "~/lib/session";

import type { Route } from "./+types/home";

export async function loader({ request }: Route.LoaderArgs) {
  const signedIn = /session=/.test(request.headers.get("cookie") ?? "");

  return load(request, async (api) => {
    const [trending, latest, local, tags, people, history] = await Promise.all([
      api.listTrendingTracks({ query: { limit: 12 } }),
      api.listLatestTracks({ query: { limit: 12 } }),
      api.listLatestTracks({ query: { limit: 12, scope: "local" } }),
      api.listTrendingTags({ query: { limit: 12 } }),
      api.listSuggestedUsers({ query: { limit: 5 } }),
      signedIn ? api.getHistory({ query: { limit: 3 } }).catch(() => null) : null,
    ]);
    const top = tags.items.slice(0, 2).map((t) => t.tag);
    const byTag = await Promise.all(
      top.map((tag) => api.listTrendingTracks({ query: { tag, limit: 12, days: 90 } })),
    );

    return {
      trending: trending.items,
      latest: latest.items,
      local: local.items,
      tags: tags.items,
      people: people.items,
      history: history?.items.map((h) => h.track) ?? [],
      shelves: top
        .map((tag, i) => ({ tag, tracks: byTag[i]!.items }))
        .filter((s) => s.tracks.length > 2),
    };
  });
}

export const meta: Route.MetaFunction = ({ matches }) => pageMeta(rootOf(matches), { path: "/" });

export default function Home({ loaderData: d }: Route.ComponentProps) {
  const me = useMe();
  const instance = useInstance()!;
  const lead = d.trending.find((t) => t.waveform?.length && t.state === "ready");
  const mixed = d.latest.some((t) => !t.isLocal);
  // All of them, even when a small server repeats its few tracks: the page should look full from the first day.
  const shelves = [
    { title: t("home.trending"), tracks: d.trending, source: "trending" },
    { title: mixed ? t("home.newEverywhere") : t("home.new"), tracks: d.latest, source: "latest" },
    ...(mixed
      ? [{ title: t("home.newHere", { site: instance.name }), tracks: d.local, source: "local" }]
      : []),
    ...d.shelves.map((s) => ({
      title: `#${s.tag}`,
      to: tagPath(s.tag),
      tracks: s.tracks,
      source: `tag:${s.tag}`,
    })),
  ];

  return (
    <>
      {!me && <Welcome lead={lead} list={d.trending} />}
      <div className="wrap split">
        <div className="main-col">
          {me && <h1 className="sr">{t("home.title")}</h1>}
          {!d.latest.length ? (
            <Empty
              title={t("home.empty")}
              action={
                <Link className="btn btn-solid btn-md" to="/upload">
                  {t("home.uploadFirst")}
                </Link>
              }
            >
              {t("home.emptyText", { site: instance.name })}
            </Empty>
          ) : (
            <>
              {shelves.map((s) => (
                <Shelf key={s.source} {...s} />
              ))}
            </>
          )}
        </div>
        <aside className="side" aria-label={t("side.explore")}>
          <WhoToFollow people={d.people} />
          <RecentPlays tracks={d.history} />
          <PopularTags tags={d.tags.map((t) => t.tag)} />
          <Colophon />
        </aside>
      </div>
    </>
  );
}
