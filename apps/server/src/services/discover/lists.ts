import { and, desc, sql } from "drizzle-orm";

import type { App } from "../../app.ts";
import { tracks, users } from "../../db/schema/index.ts";
import { afterKeyset, encodeKeyset, paginate } from "../../lib/cursor.ts";
import {
  listedTrack,
  notMuted,
  toTracks,
  trackWithUser,
  type ViewerId,
} from "../../present/index.ts";
import { ownerJoin } from "../tracks/find.ts";
import { filters, type ListInput } from "./filters.ts";

export async function latest(app: App, viewer: ViewerId, input: ListInput) {
  const rows = await app.db
    .select({ ...trackWithUser, at: tracks.publishedAt, id: tracks.id })
    .from(tracks)
    .innerJoin(users, ownerJoin)
    .where(
      and(
        listedTrack(viewer),
        notMuted(viewer),
        sql`${tracks.publishedAt} is not null`,
        filters(input),
        afterKeyset(input.cursor, tracks.publishedAt, tracks.id),
      ),
    )
    .orderBy(desc(tracks.publishedAt), desc(tracks.id))
    .limit(input.limit + 1);
  const { items, nextCursor } = paginate(rows, input.limit, (row) =>
    encodeKeyset({ at: row.at ?? new Date(0), id: row.id }),
  );

  return { items: await toTracks(app, items, viewer), nextCursor };
}
