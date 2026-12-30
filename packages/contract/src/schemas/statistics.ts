import { z } from "zod";

import { Track } from "./tracks.ts";

const Day = z.iso.date().describe("A day in UTC, such as `2026-12-31`.");

export const StatisticsQuery = z.object({
  days: z.coerce
    .number()
    .int()
    .min(1)
    .max(366)
    .default(30)
    .describe("How many days, up to and including today."),
  track: z.uuid().optional().describe("Only this track. It must be yours."),
});

export const Statistics = z.object({
  since: Day.describe("Plays are counted by day from here on. Nothing is known about days before."),
  plays: z.number().int().describe("Plays on this server in these days."),
  days: z
    .array(z.object({ day: Day, plays: z.number().int() }))
    .describe("Every day asked for, oldest first. The last one is today."),
  hasTracks: z.boolean().describe("Whether you have any track, also a private or unplayed one."),
  tracks: z
    .array(
      z.object({
        plays: z.number().int().describe("Plays in these days."),
        track: Track.pick({
          id: true,
          path: true,
          title: true,
          artworkUrl: true,
          visibility: true,
          counts: true,
        }).describe("`counts` holds the totals of all time."),
      }),
    )
    .describe("The 50 most played in these days. With `track`, only that one, played or not."),
});

export type StatisticsQuery = z.infer<typeof StatisticsQuery>;
export type Statistics = z.infer<typeof Statistics>;
