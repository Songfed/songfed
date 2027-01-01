import { ArrowLeft } from "@phosphor-icons/react";
import { data, Link } from "react-router";

import { type Range, RANGES, readRange } from "~/components/stats/columns";
import { daySpan, longDay } from "~/components/stats/day";
import { PlaysChart } from "~/components/stats/plays-chart";
import { PlaysNumbers } from "~/components/stats/plays-numbers";
import { TopTracks } from "~/components/stats/top-tracks";
import { TrackTotals } from "~/components/stats/track-totals";
import { Empty } from "~/components/ui/empty";
import type { Statistics } from "~/lib/api/client";
import { load } from "~/lib/api/server";
import { cx } from "~/lib/cx";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";

import type { Route } from "./+types/stats";

export const loader = ({ request }: Route.LoaderArgs) =>
  load(request, async (api) => {
    const { searchParams } = new URL(request.url);
    const range = readRange(searchParams.get("days"));
    const trackId = searchParams.get("track") ?? undefined;

    // Someone changed the address: no such track, rather than a page that broke.
    if (trackId && !/^[0-9a-f-]{36}$/i.test(trackId)) {
      throw data({ message: "Not found" }, { status: 404 });
    }

    const stats = await api.getStatistics({ query: { days: range, track: trackId } });

    return { stats, range, trackId };
  });
export const meta: Route.MetaFunction = ({ matches, loaderData }) => {
  const track = loaderData?.trackId ? loaderData.stats.tracks[0]?.track : undefined;
  const title = track ? t("stats.ofTrack", { title: track.title }) : t("stats.title");

  return pageMeta(rootOf(matches), { title, noindex: true });
};

const address = (days: Range, track?: string) =>
  `/stats?days=${days}${track ? `&track=${track}` : ""}`;

export default function Stats({ loaderData }: Route.ComponentProps) {
  const { stats, range, trackId } = loaderData;
  const one = trackId ? stats.tracks[0]?.track : undefined;

  if (!stats.hasTracks) {
    return <NothingYet />;
  }

  return (
    <div className="wrap stats-page">
      <h1 className="page-title">{t("stats.title")}</h1>
      {one && (
        <div className="stats-one">
          <h2>
            <Link to={one.path}>{one.title}</Link>
          </h2>
          <Link to={address(range)}>
            <ArrowLeft aria-hidden="true" /> {t("stats.allTracks")}
          </Link>
        </div>
      )}
      <Ranges range={range} trackId={trackId} />
      <Plays stats={stats} />
      {one ? (
        <section className="stats-tracks">
          <h2>{t("stats.allTime")}</h2>
          <TrackTotals counts={one.counts} />
        </section>
      ) : (
        <section className="stats-tracks">
          <h2>{t("stats.topTracks")}</h2>
          {stats.tracks.length > 0 ? (
            <TopTracks
              tracks={stats.tracks}
              range={rangeName(range)}
              linkTo={(id) => address(range, id)}
            />
          ) : (
            <p className="stats-note">{t("stats.none")}</p>
          )}
        </section>
      )}
    </div>
  );
}

const rangeName = (days: Range) =>
  days === 364 ? t("stats.weeks", { count: 52 }) : t("stats.days", { count: days });

const Ranges = ({ range, trackId }: { range: Range; trackId?: string }) => (
  <nav className="tabs" aria-label={t("stats.ranges")}>
    {RANGES.map((days) => (
      <Link
        key={days}
        to={address(days, trackId)}
        className={cx(days === range && "active")}
        aria-current={days === range ? "page" : undefined}
        preventScrollReset
        replace
      >
        {rangeName(days)}
      </Link>
    ))}
  </nav>
);

function Plays({ stats }: { stats: Statistics }) {
  const first = stats.days[0]!.day;
  const { since } = stats;

  return (
    <section>
      <header className="stats-total">
        <h2>{t("stats.plays", { count: stats.plays })}</h2>
        <p>
          <span>{daySpan(since > first ? since : first, stats.days.at(-1)!.day)}</span>{" "}
          <span>{t("stats.where")}</span>
        </p>
      </header>
      <PlaysChart stats={stats} />
      <PlaysNumbers stats={stats} />
      {since > first && <p className="stats-note">{t("stats.since", { day: longDay(since) })}</p>}
    </section>
  );
}

const NothingYet = () => (
  <div className="wrap">
    <Empty
      page
      title={t("stats.empty")}
      action={
        <Link to="/upload" className="btn btn-solid btn-md">
          {t("nav.upload")}
        </Link>
      }
    >
      {t("stats.emptyText")}
    </Empty>
  </div>
);
