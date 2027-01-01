import { and, asc, desc, eq, type SQL, sql } from "drizzle-orm";

import type { App } from "../../app.ts";
import { blocks, follows, likes, mutes, reposts, tracks, users } from "../../db/schema/index.ts";
import { afterKeyset, encodeKeyset, type PageInput, paginate } from "../../lib/cursor.ts";
import {
  activeUser,
  notBlocked,
  notMuted,
  toProfiles,
  toUser,
  type ViewerId,
} from "../../present/index.ts";
import { findUser } from "./find.ts";

/** Users related to someone through a table that has a time and an id. */
async function listRelated(
  app: App,
  { cursor, limit }: PageInput,
  source: {
    table: typeof follows | typeof blocks | typeof mutes | typeof likes | typeof reposts;
    user: SQL;
    where: SQL;
  },
) {
  const { table } = source;
  const rows = await app.db
    .select({ user: users, at: table.createdAt, id: table.id })
    .from(table)
    .innerJoin(users, eq(users.id, source.user))
    .where(and(source.where, activeUser, afterKeyset(cursor, table.createdAt, table.id)))
    .orderBy(desc(table.createdAt), desc(table.id))
    .limit(limit + 1);
  const { items, nextCursor } = paginate(rows, limit, encodeKeyset);

  return { items: items.map((row) => toUser(app.config, row.user)), nextCursor };
}

const accepted = eq(follows.accepted, true);

export async function listFollowers(app: App, ref: string, viewer: ViewerId, page: PageInput) {
  const user = await findUser(app, ref);

  return listRelated(app, page, {
    table: follows,
    user: sql`${follows.followerId}`,
    where: and(eq(follows.followeeId, user.id), accepted, notBlocked(viewer)) as SQL,
  });
}

export async function listFollowing(app: App, ref: string, viewer: ViewerId, page: PageInput) {
  const user = await findUser(app, ref);

  return listRelated(app, page, {
    table: follows,
    user: sql`${follows.followeeId}`,
    where: and(eq(follows.followerId, user.id), accepted, notBlocked(viewer)) as SQL,
  });
}

export const listFollowRequests = (app: App, userId: string, page: PageInput) =>
  listRelated(app, page, {
    table: follows,
    user: sql`${follows.followerId}`,
    where: and(eq(follows.followeeId, userId), eq(follows.accepted, false)) as SQL,
  });
export const listBlocks = (app: App, userId: string, page: PageInput) =>
  listRelated(app, page, {
    table: blocks,
    user: sql`${blocks.blockedId}`,
    where: eq(blocks.blockerId, userId),
  });
export const listMutes = (app: App, userId: string, page: PageInput) =>
  listRelated(app, page, {
    table: mutes,
    user: sql`${mutes.mutedId}`,
    where: eq(mutes.muterId, userId),
  });
export const listReactors = (
  app: App,
  trackId: string,
  kind: "likes" | "reposts",
  viewer: ViewerId,
  page: PageInput,
) => {
  const table = kind === "likes" ? likes : reposts;

  return listRelated(app, page, {
    table,
    user: sql`${table.userId}`,
    where: and(eq(table.trackId, trackId), notBlocked(viewer)) as SQL,
  });
};

export async function suggestUsers(app: App, viewer: ViewerId, limit: number) {
  const rows = await app.db
    .select({ user: users })
    .from(users)
    .where(
      and(
        activeUser,
        notBlocked(viewer),
        notMuted(viewer),
        sql`exists (select 1 from ${tracks} t where t.user_id = ${users.id} and t.visibility = 'public' and t.state = 'ready')`,
        viewer
          ? sql`${users.id} <> ${viewer} and not exists (select 1 from ${follows} f where f.follower_id = ${viewer} and f.followee_id = ${users.id})`
          : undefined,
      ),
    )
    .orderBy(desc(users.followerCount), asc(users.createdAt))
    .limit(limit);

  return {
    items: await toProfiles(
      app,
      rows.map((row) => row.user),
      viewer,
    ),
  };
}
