import { and, desc, eq, sql } from "drizzle-orm";

import type { App } from "../../app.ts";
import { likes, reposts, tracks, users } from "../../db/schema/index.ts";
import { afterKeyset, encodeKeyset, type PageInput, paginate } from "../../lib/cursor.ts";
import { listedTrack, toTracks, trackWithUser, type ViewerId } from "../../present/index.ts";
import { findUser } from "../users/find.ts";
import { ownerJoin } from "./find.ts";

export async function listUserTracks(
  app: App,
  ref: string,
  viewer: ViewerId,
  { cursor, limit }: PageInput,
) {
  const owner = await findUser(app, ref);
  const own = owner.id === viewer;
  // Owners also see tracks without a publication date, so sort those by upload.
  const at = sql<Date>`coalesce(${tracks.publishedAt}, ${tracks.createdAt})`.mapWith(
    tracks.createdAt,
  );
  const rows = await app.db
    .select({ ...trackWithUser, at, id: tracks.id })
    .from(tracks)
    .innerJoin(users, ownerJoin)
    .where(
      and(
        eq(tracks.userId, owner.id),
        own ? undefined : listedTrack(viewer),
        afterKeyset(cursor, at, tracks.id),
      ),
    )
    .orderBy(desc(at), desc(tracks.id))
    .limit(limit + 1);
  const { items, nextCursor } = paginate(rows, limit, encodeKeyset);

  return { items: await toTracks(app, items, viewer), nextCursor };
}

export async function listReacted(
  app: App,
  ref: string,
  kind: "likes" | "reposts",
  viewer: ViewerId,
  { cursor, limit }: PageInput,
) {
  const person = await findUser(app, ref);
  const table = kind === "likes" ? likes : reposts;
  const rows = await app.db
    .select({ ...trackWithUser, at: table.createdAt, id: table.id })
    .from(table)
    .innerJoin(tracks, eq(tracks.id, table.trackId))
    .innerJoin(users, ownerJoin)
    .where(
      and(
        eq(table.userId, person.id),
        listedTrack(viewer),
        afterKeyset(cursor, table.createdAt, table.id),
      ),
    )
    .orderBy(desc(table.createdAt), desc(table.id))
    .limit(limit + 1);
  const { items, nextCursor } = paginate(rows, limit, encodeKeyset);

  return { items: await toTracks(app, items, viewer), nextCursor };
}
