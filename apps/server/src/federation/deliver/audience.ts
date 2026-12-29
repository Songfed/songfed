import { and, eq, isNotNull, isNull, type SQL, sql } from "drizzle-orm";

import type { App } from "../../app.ts";
import type { Tx } from "../../db/index.ts";
import { follows, users } from "../../db/schema/index.ts";
import type { TrackRow } from "../../present/index.ts";

export const remoteUsers = (app: App, where: SQL, db: Tx = app.db) =>
  db
    .select({ id: users.id, apId: users.apId, inbox: users.inbox, sharedInbox: users.sharedInbox })
    .from(users)
    .where(and(isNotNull(users.domain), isNull(users.suspendedAt), isNull(users.deletedAt), where));

export const remoteFollowers = (app: App, userId: string) =>
  remoteUsers(
    app,
    sql`${users.id} in (select f.follower_id from ${follows} f where f.followee_id = ${userId} and f.accepted)`,
  );

/**
 * People elsewhere who may hold a copy: whoever reacted, and followers if the track was
 * announced to them. Followers never hear of a track that was unlisted from the start.
 */
export const trackAudience = (app: App, track: TrackRow, db?: Tx) =>
  remoteUsers(
    app,
    sql`${users.id} in (
      select f.follower_id from ${follows} f where f.followee_id = ${track.userId} and f.accepted and ${track.announcedAt !== null}
      union select l.user_id from likes l where l.track_id = ${track.id}
      union select r.user_id from reposts r where r.track_id = ${track.id}
      union select c.user_id from comments c where c.track_id = ${track.id})`,
    db,
  );

export const getUser = async (app: App, id: string, db: Tx = app.db) =>
  (await db.select().from(users).where(eq(users.id, id)))[0];
