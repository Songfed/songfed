import type { StatisticsQuery, Track } from "@app/contract";

import type { Handlers } from "../context.ts";
import { Fail, missing } from "../errors.ts";
import { seededRandom } from "../random.ts";
import { db } from "../state.ts";
import { showTrack } from "../views.ts";

/** The mock server "began to count" this many days ago, so the longest range shows the gap. */
const COUNTED_DAYS = 250;
const dayAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

/** Invented plays, newest first: more at weekends and just after the release. */
function inventPlays(t: Track, days: number) {
  const random = seededRandom(t.title.length * 977 + t.counts.plays);
  const age = (Date.now() - Date.parse(t.publishedAt ?? t.createdAt)) / 86_400_000;

  return Array.from({ length: days }, (_, i) => {
    const chance = random();

    if (i > Math.max(age, 120) || i >= COUNTED_DAYS) {
      return 0;
    }

    const weekend = [0, 6].includes(new Date(dayAgo(i)).getUTCDay()) ? 1.5 : 1;

    return Math.round((t.counts.plays / 400) * weekend * (0.5 + chance));
  });
}

export const statisticsHandlers: Handlers = {
  getStatistics: (c) => {
    const { days, track: only } = c.query as StatisticsQuery;
    const asked = only ? db.tracks.find((t) => t.id === only) : undefined;

    if (only && !asked) {
      throw missing("That track");
    }

    if (asked && asked.user.id !== c.me!.id) {
      throw new Fail(403, "forbidden", "You can only do this with your own tracks.");
    }

    const own = asked ? [asked] : db.tracks.filter((t) => t.user.id === c.me!.id);
    const counted = own.map((t) => ({ track: showTrack(c.me)(t), perDay: inventPlays(t, days) }));
    const list = Array.from({ length: days }, (_, i) => ({
      day: dayAgo(days - 1 - i),
      plays: counted.reduce((sum, { perDay }) => sum + perDay[days - 1 - i]!, 0),
    }));
    const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);

    return {
      since: dayAgo(COUNTED_DAYS - 1),
      plays: sum(list.map(({ plays }) => plays)),
      days: list,
      hasTracks: own.length > 0,
      tracks: counted
        .map(({ track, perDay }) => ({ track, plays: sum(perDay) }))
        .filter(({ plays }) => asked || plays > 0)
        .sort((a, b) => b.plays - a.plays),
    };
  },
};
