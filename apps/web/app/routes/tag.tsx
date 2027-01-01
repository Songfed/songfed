import { NavLink } from "react-router";

import { TrackList } from "~/components/lists/track-list";
import { Colophon } from "~/components/side/colophon";
import { Empty } from "~/components/ui/empty";
import { api } from "~/lib/api/client";
import { load } from "~/lib/api/server";
import { tagPath } from "~/lib/format";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";

import type { Route } from "./+types/tag";

export const loader = ({ request, params }: Route.LoaderArgs) =>
  load(request, async (a) => {
    const latest = new URL(request.url).searchParams.get("sort") === "new";
    const query = tagQuery(params.tag);

    return {
      latest,
      tracks: latest
        ? await a.listLatestTracks({ query })
        : await a.listTrendingTracks({ query: { ...query, days: 90 } }),
    };
  });
/** Genres have capitals or spaces ("Drum & Bass"); hashtags never do. */
const isTag = (name: string) => /^[\p{Ll}\p{N}_]+$/u.test(name);
const tagQuery = (name: string) => (isTag(name) ? { tag: name } : { genre: name });

export const meta: Route.MetaFunction = ({ params, matches }) =>
  pageMeta(rootOf(matches), {
    title: t("tag.title", { tag: params.tag }),
    description: t("tag.about", { tag: params.tag }),
    path: tagPath(params.tag),
  });

export default function Tag({ loaderData: { latest, tracks }, params }: Route.ComponentProps) {
  const path = tagPath(params.tag);

  return (
    <div className="wrap split">
      <div className="main-col">
        <h1 className="page-title">
          {isTag(params.tag) && "#"}
          {params.tag}
        </h1>
        <nav className="tabs" aria-label={t("tag.order")}>
          <NavLink
            to={path}
            className={() => (latest ? "" : "active")}
            aria-current={latest ? undefined : "page"}
          >
            {t("tag.popular")}
          </NavLink>
          <NavLink
            to={`${path}?sort=new`}
            className={() => (latest ? "active" : "")}
            aria-current={latest ? "page" : undefined}
          >
            {t("tag.newest")}
          </NavLink>
        </nav>
        <TrackList
          key={String(latest)}
          first={tracks}
          source={`tag:${params.tag}:${latest}`}
          next={(cursor) => {
            const query = { ...tagQuery(params.tag), cursor };

            return latest
              ? api.listLatestTracks({ query })
              : api.listTrendingTracks({ query: { ...query, days: 90 } });
          }}
          empty={
            <Empty title={t("tag.empty", { tag: params.tag })}>
              {t(isTag(params.tag) ? "tag.emptyTag" : "tag.emptyGenre")}
            </Empty>
          }
        />
      </div>
      <aside className="side">
        <Colophon />
      </aside>
    </div>
  );
}
