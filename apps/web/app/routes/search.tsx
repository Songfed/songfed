import { NavLink, redirect } from "react-router";

import { RemoteLookup } from "~/components/search/remote-lookup";
import { PAGE_SIZE, SearchResults, type SearchType } from "~/components/search/search-results";
import { Empty } from "~/components/ui/empty";
import { Rich } from "~/components/ui/rich";
import { Tag } from "~/components/ui/tag";
import { load, serverApi } from "~/lib/api/server";
import { t } from "~/lib/i18n";
import { looksRemote } from "~/lib/looks-remote";
import { pageMeta, rootOf } from "~/lib/meta";

import type { Route } from "./+types/search";

const tabs = (): Record<SearchType, string> => ({
  all: t("search.everything"),
  tracks: t("search.tracks"),
  users: t("search.people"),
  playlists: t("search.playlists"),
});

export const loader = ({ request }: Route.LoaderArgs) => {
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 200);
  // Hashtags in posts on other servers point here.
  const tag = /^#([^\s#/]+)$/.exec(q)?.[1];

  if (tag) {
    throw redirect(`/tags/${encodeURIComponent(tag)}`);
  }

  const asked = url.searchParams.get("type") ?? "";
  const type = Object.hasOwn(tabs(), asked) ? (asked as SearchType) : "all";

  if (!q) {
    return serverApi(request)
      .listTrendingTags({ query: { limit: 30 } })
      .then(
        (r) => ({ q, type, results: null, tags: r.items.map((x) => x.tag) }),
        () => ({ q, type, results: null, tags: [] as string[] }),
      );
  }

  return load(request, async (a) => ({
    q,
    type,
    results: await a.search({ query: { q, type, limit: type === "all" ? 6 : PAGE_SIZE } }),
    tags: [] as string[],
  }));
};

export const meta: Route.MetaFunction = ({ loaderData, matches }) =>
  pageMeta(rootOf(matches), {
    title: loaderData?.q ? t("search.for", { query: loaderData.q }) : t("search.title"),
    noindex: true,
  });

export default function Search({ loaderData: { q, type, results, tags } }: Route.ComponentProps) {
  const link = (t: SearchType) =>
    `/search?q=${encodeURIComponent(q)}${t === "all" ? "" : `&type=${t}`}`;
  const none =
    results && !results.tracks.length && !results.users.length && !results.playlists.length;
  // Nobody here by that handle or link, so the other server is asked at once.
  const unseen = Boolean(none) && type === "all" && looksRemote(q);

  return (
    <div className="wrap">
      <form
        action="/search"
        role="search"
        aria-label={t("search.all")}
        className={`search search-big${results ? " has-results" : ""}`}
      >
        <input
          type="search"
          name="q"
          key={q}
          defaultValue={q}
          required
          maxLength={200}
          placeholder={t("search.placeholder")}
          aria-label={t("search.all")}
          autoComplete="off"
          autoFocus={!q}
          enterKeyHint="search"
        />
        <button type="submit" className="btn btn-solid btn-lg">
          {t("search.title")}
        </button>
      </form>
      {!results ? (
        <section className="search-start">
          <h1 className="page-title">{t("search.find")}</h1>
          <p>
            <Rich text="search.start" tags={{ handle: (handle) => <b>{handle}</b> }} />
          </p>
          {tags.length > 0 && (
            <ul className="tag-list">
              {tags.map((t) => (
                <li key={t}>
                  <Tag name={t} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <>
          <h1 className="page-title">{t("search.results", { query: q })}</h1>
          {looksRemote(q) && <RemoteLookup key={q} q={q} auto={unseen} />}
          {!unseen && (
            <>
              <nav className="tabs" aria-label={t("search.type")}>
                {(Object.entries(tabs()) as [SearchType, string][]).map(([value, label]) => (
                  <NavLink
                    key={value}
                    to={link(value)}
                    className={() => (type === value ? "active" : "")}
                    aria-current={type === value ? "page" : undefined}
                  >
                    {label}
                  </NavLink>
                ))}
              </nav>
              {none ? (
                <Empty title={t("search.none")}>{t("search.noneText")}</Empty>
              ) : (
                <SearchResults
                  key={`${q}|${type}`}
                  q={q}
                  type={type}
                  results={results}
                  link={link}
                />
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
