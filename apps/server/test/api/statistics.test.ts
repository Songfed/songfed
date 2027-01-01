import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { trackDays } from "../../src/db/schema/index.ts";
import { daysUntil } from "../../src/lib/days.ts";
import { failure, type Instance, type Person, publishTrack, startInstance } from "../harness.ts";

let server: Instance;
let artist: Person;
let other: Person;

beforeAll(async () => {
  server = await startInstance();
  artist = await server.join("artist");
  other = await server.join("other");
});
afterAll(() => server?.stop());

const play = (who: Person["api"], id: string) => who.recordPlay({ params: { id } });
const ago = (days: number) => daysUntil(new Date(), days + 1)[0]!;
const store = (trackId: string, day: string, plays: number) =>
  server.running.app.db.insert(trackDays).values({ trackId, day, plays });

describe("statistics", () => {
  it("counts plays per day, once per listener like the public number", async () => {
    const quiet = await publishTrack(artist, "Quiet");
    const loud = await publishTrack(artist, "Loud");
    const foreign = await publishTrack(other, "Not mine");

    for (const id of [loud.id, loud.id, quiet.id, foreign.id]) {
      await play(other.api, id);
    }

    await play(server.anonymous(), loud.id);

    const stats = await artist.api.getStatistics({ query: { days: 7 } });

    expect(stats.since).toBe(ago(0));
    expect(stats.days.map(({ day }) => day)).toEqual(daysUntil(new Date(), 7));
    expect(stats.days.map(({ plays }) => plays)).toEqual([0, 0, 0, 0, 0, 0, 3]);
    expect(stats.plays).toBe(3);
    expect(stats.tracks.map(({ plays, track }) => [track.title, plays])).toEqual([
      ["Loud", 2],
      ["Quiet", 1],
    ]);
    expect(stats.tracks[0]?.track).toMatchObject({ path: loud.path, counts: { plays: 2 } });
  });

  it("adds up only the days asked for", async () => {
    const track = await publishTrack(artist, "Old favourite");

    await store(track.id, ago(6), 5);
    await store(track.id, ago(7), 100);
    const ask = (days: number) =>
      artist.api.getStatistics({ query: { days, track: track.id } }).then((s) => s.plays);

    expect(await ask(7)).toBe(5);
    expect(await ask(8)).toBe(105);
  });

  it("shows one track, also before anyone played it", async () => {
    const track = await publishTrack(artist, "Unheard", { visibility: "private" });
    const stats = await artist.api.getStatistics({ query: { track: track.id } });

    expect(stats.days).toHaveLength(30);
    expect(stats).toMatchObject({ plays: 0, tracks: [{ plays: 0, track: { id: track.id } }] });
  });

  it("is only for the artist", async () => {
    const mine = await publishTrack(artist, "Mine");
    const hidden = await publishTrack(artist, "Hidden", { visibility: "private" });
    const ask = (who: Person["api"], track?: string) =>
      failure(who.getStatistics({ query: { track } }));

    expect(await ask(server.anonymous())).toMatchObject({ status: 401 });
    expect(await ask(other.api, mine.id)).toMatchObject({ status: 403 });
    expect(await ask(other.api, hidden.id)).toMatchObject({ status: 404 });
    const nobodyYet = await server.join("newcomer");

    expect(await nobodyYet.api.getStatistics()).toMatchObject({
      plays: 0,
      tracks: [],
      hasTracks: false,
    });
    await publishTrack(nobodyYet, "Draft", { visibility: "private" });
    expect(await nobodyYet.api.getStatistics()).toMatchObject({ tracks: [], hasTracks: true });
  });

  it("loses no play when many arrive at once", async () => {
    const track = await publishTrack(artist, "Rush hour");
    const crowd = await Promise.all(Array.from({ length: 12 }, (_, i) => server.join(`fan${i}`)));

    await Promise.all(crowd.map(({ api }) => play(api, track.id)));
    const { plays } = await artist.api.getStatistics({ query: { track: track.id } });

    expect(plays).toBe(12);
  });

  it("goes away with the track", async () => {
    const track = await publishTrack(artist, "Short life");

    await play(other.api, track.id);
    await artist.api.deleteTrack({ params: { id: track.id } });
    const rows = await server.running.app.db.select().from(trackDays);

    expect(rows.some((row) => row.trackId === track.id)).toBe(false);
  });
});
