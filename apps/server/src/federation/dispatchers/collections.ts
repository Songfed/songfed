import type { Federation } from "@fedify/fedify";
import { and, asc, count, desc, eq } from "drizzle-orm";

import type { App } from "../../app.ts";
import { follows, tracks, users } from "../../db/schema/index.ts";
import { trackColumns } from "../../present/index.ts";
import { actorUri, createActivity } from "../objects.ts";
import { activeLocal } from "./lookup.ts";

const PAGE = 20;

const offsetOf = (cursor: string) => (/^\d{1,9}$/.test(cursor) ? Number(cursor) : 0);
const nextOf = (offset: number, found: number) => (found > PAGE ? String(offset + PAGE) : null);

const published = (userId: string) =>
  and(eq(tracks.userId, userId), eq(tracks.state, "ready"), eq(tracks.visibility, "public"));

/** A person's published tracks. */
export function serveOutbox(federation: Federation<void>, getApp: () => App) {
  federation
    .setOutboxDispatcher("/ap/users/{identifier}/outbox", async (ctx, identifier, cursor) => {
      const user = cursor === null ? null : await activeLocal(getApp(), identifier);

      if (!user || cursor === null) {
        return null;
      }

      const offset = offsetOf(cursor);
      const rows = await getApp()
        .db.select(trackColumns)
        .from(tracks)
        .where(published(user.id))
        .orderBy(desc(tracks.publishedAt), desc(tracks.id))
        .offset(offset)
        .limit(PAGE + 1);

      return {
        items: rows.slice(0, PAGE).map((track) => createActivity(getApp(), ctx, track, user)),
        nextCursor: nextOf(offset, rows.length),
      };
    })
    .setCounter(async (_ctx, identifier) => {
      if (!(await activeLocal(getApp(), identifier))) {
        return null;
      }

      const [row] = await getApp()
        .db.select({ n: count() })
        .from(tracks)
        .where(published(identifier));

      return row?.n ?? 0;
    })
    .setFirstCursor(async () => "0");
}

/** A person's followers, and the people they follow. */
export function serveFollows(federation: Federation<void>, getApp: () => App) {
  federation
    .setFollowersDispatcher("/ap/users/{identifier}/followers", async (ctx, identifier, cursor) => {
      const page = await followPage(getApp(), "followers", identifier, cursor);

      if (!page) {
        return null;
      }

      return {
        items: page.people.map((user) => ({
          id: actorUri(ctx, user),
          inboxId: user.inbox ? new URL(user.inbox) : ctx.getInboxUri(user.id),
        })),
        nextCursor: page.nextCursor,
      };
    })
    .setCounter((_ctx, identifier) => countFollows(getApp(), "followers", identifier))
    .setFirstCursor(async () => "0");

  federation
    .setFollowingDispatcher("/ap/users/{identifier}/following", async (ctx, identifier, cursor) => {
      const page = await followPage(getApp(), "following", identifier, cursor);

      if (!page) {
        return null;
      }

      return {
        items: page.people.map((user) => actorUri(ctx, user)),
        nextCursor: page.nextCursor,
      };
    })
    .setCounter((_ctx, identifier) => countFollows(getApp(), "following", identifier))
    .setFirstCursor(async () => "0");
}

type Side = "followers" | "following";

/** The column that holds the person whose list it is, and the one with the people on it. */
const columnsOf = (side: Side) =>
  side === "followers"
    ? { mine: follows.followeeId, other: follows.followerId }
    : { mine: follows.followerId, other: follows.followeeId };

async function followPage(app: App, side: Side, identifier: string, cursor: string | null) {
  if (cursor === null || !(await activeLocal(app, identifier))) {
    return null;
  }

  const { mine, other } = columnsOf(side);
  const offset = offsetOf(cursor);
  const rows = await app.db
    .select({ user: users })
    .from(follows)
    .innerJoin(users, eq(users.id, other))
    .where(and(eq(mine, identifier), eq(follows.accepted, true)))
    .orderBy(asc(follows.createdAt), asc(follows.id))
    .offset(offset)
    .limit(PAGE + 1);

  return {
    people: rows.slice(0, PAGE).map(({ user }) => user),
    nextCursor: nextOf(offset, rows.length),
  };
}

async function countFollows(app: App, side: Side, identifier: string) {
  if (!(await activeLocal(app, identifier))) {
    return null;
  }

  const { mine } = columnsOf(side);
  const [row] = await app.db
    .select({ n: count() })
    .from(follows)
    .where(and(eq(mine, identifier), eq(follows.accepted, true)));

  return row?.n ?? 0;
}
