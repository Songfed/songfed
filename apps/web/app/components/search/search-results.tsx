import { useState } from "react";
import { Link } from "react-router";

import { More } from "~/components/lists/more";
import { PeopleGrid } from "~/components/people/people-grid";
import { PlaylistCard } from "~/components/playlist/playlist-card";
import { TrackPost } from "~/components/track/track-post";
import { api, type SearchResults as Found } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { usePages } from "~/lib/use-pages";

export const PAGE_SIZE = 20;
export type SearchType = "all" | "tracks" | "users" | "playlists";

export function SearchResults({
  q,
  type,
  results,
  link,
}: {
  q: string;
  type: SearchType;
  results: Found;
  link: (t: SearchType) => string;
}) {
  const page = <T,>(items: T[], offset = 0) => ({
    items,
    nextCursor: type !== "all" && items.length === PAGE_SIZE ? String(offset + PAGE_SIZE) : null,
  });
  const next = (k: "tracks" | "users" | "playlists") => async (c: string) =>
    page(
      (await api.search({ query: { q, type: k, limit: PAGE_SIZE, offset: Number(c) } }))[
        k
      ] as never[],
      Number(c),
    );
  const [first] = useState(() => ({
    tracks: page(results.tracks),
    users: page(results.users),
    playlists: page(results.playlists),
  }));
  const tracks = usePages(first.tracks, next("tracks"));
  const users = usePages(first.users, next("users"));
  const playlists = usePages(first.playlists, next("playlists"));
  const head = (label: string, part: SearchType) =>
    type === "all" && (
      <header className="result-head">
        <h2>{label}</h2>
        <Link to={link(part)}>{t("common.viewAll")}</Link>
      </header>
    );

  return (
    <div className="results">
      {users.items.length > 0 && (
        <section>
          {head(t("search.people"), "users")}
          <PeopleGrid people={users.items} />
          <More pages={users} />
        </section>
      )}
      {tracks.items.length > 0 && (
        <section>
          {head(t("search.tracks"), "tracks")}
          <div className="posts">
            {tracks.items.map((t) => (
              <TrackPost
                key={t.id}
                track={t}
                list={tracks.items}
                source={`search:${q}`}
                heading="h3"
              />
            ))}
          </div>
          <More pages={tracks} />
        </section>
      )}
      {playlists.items.length > 0 && (
        <section>
          {head(t("search.playlists"), "playlists")}
          <ul className="grid">
            {playlists.items.map((p) => (
              <PlaylistCard key={p.id} playlist={p} />
            ))}
          </ul>
          <More pages={playlists} />
        </section>
      )}
    </div>
  );
}
