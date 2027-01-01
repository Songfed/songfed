import { t } from "@app/i18n/node";
import { and, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";

import type { App } from "../app.ts";
import type { Tx } from "../db/index.ts";
import { follows, jobs, users } from "../db/schema/index.ts";
import { fetchRemote } from "../federation/remote/fetch.ts";
import { readColumns, toCsv } from "../lib/csv.ts";
import { invalidField, notFound } from "../lib/errors.ts";
import { activeUser } from "../present/index.ts";
import { follow } from "./social/index.ts";
import { userRef } from "./users/find.ts";

const MAX_ACCOUNTS = 5000;
/** A full list takes about 17 minutes, and other people's lists fit in between. */
const EVERY_MS = 200;
/** How many failed accounts are listed. */
const MAX_FAILED = 200;

/** Who someone follows, in the format of Mastodon's own export. */
export async function exportFollows(app: App, userId: string) {
  const rows = await app.db
    .select({ username: users.username, domain: users.domain })
    .from(follows)
    .innerJoin(users, eq(users.id, follows.followeeId))
    .where(and(eq(follows.followerId, userId), eq(follows.accepted, true), activeUser))
    .orderBy(desc(follows.createdAt));

  return {
    csv: toCsv([
      ["Account address", "Show boosts", "Notify on new posts", "Languages"],
      ...rows.map((row) => [
        `${row.username}@${row.domain ?? app.config.domain}`,
        "true",
        "false",
        "",
      ]),
    ]),
  };
}

const importsOf = (userId: string) =>
  and(eq(jobs.type, "import-follow"), sql`${jobs.payload}->>'userId' = ${userId}`);

/** Follows everyone in a list, one after another in the background. */
export async function importFollows(app: App, userId: string, csv: string) {
  const handles = new Set(
    readColumns(csv, ["Account address"])
      .map((row) => row["Account address"].replace(/^@/, "").toLowerCase())
      .filter((handle) => /^[^@\s/]{1,100}@[^@\s/]{1,253}$/.test(handle)),
  );

  if (handles.size === 0) {
    throw invalidField("csv", t("errors.noAccounts"));
  }

  if (handles.size > MAX_ACCOUNTS) {
    throw invalidField("csv", t("errors.tooManyAccounts", { count: MAX_ACCOUNTS }));
  }

  await app.db.delete(jobs).where(and(importsOf(userId), isNotNull(jobs.failedAt)));
  await app.jobs.addMany(
    "import-follow",
    [...handles].map((handle) => ({
      payload: { userId, handle },
      key: `${userId}:${handle}`,
    })),
    EVERY_MS,
  );

  return followImport(app, userId);
}

/** What is left of an import, and who couldn't be followed. */
export async function followImport(app: App, userId: string) {
  const waiting = await app.db.$count(jobs, and(importsOf(userId), isNull(jobs.failedAt)));
  const failed = await app.db
    .select({ handle: sql<string>`${jobs.payload}->>'handle'` })
    .from(jobs)
    .where(and(importsOf(userId), isNotNull(jobs.failedAt)))
    .orderBy(jobs.failedAt)
    .limit(MAX_FAILED);

  return { waiting, failed: failed.map((row) => row.handle) };
}

export const dropFollowImport = (tx: Tx, userId: string) =>
  tx.delete(jobs).where(importsOf(userId));

/** Follows one account from a list. Their tracks load when somebody opens their page. */
export async function importFollow(app: App, userId: string, handle: string) {
  const [me] = await app.db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, userId), activeUser));

  if (!me) {
    return;
  }

  const find = async () => {
    const [user] = await app.db
      .select({ id: users.id })
      .from(users)
      .where(and(userRef(app, handle), activeUser));

    return user?.id;
  };
  let target = await find();

  if (!target && !handle.endsWith(`@${app.config.domain}`)) {
    const found = await fetchRemote(app, handle, { backfill: false });

    target = found?.user.id;
  }

  if (!target) {
    throw notFound("user");
  }

  if (target === userId) {
    return;
  }

  await follow(app, userId, target);
}
