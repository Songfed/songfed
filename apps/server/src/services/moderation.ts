import type { ReportCreate } from "@app/contract";
import { t } from "@app/i18n/node";
import { and, desc, eq, inArray, isNotNull, isNull, type SQL, sql } from "drizzle-orm";

import type { App } from "../app.ts";
import {
  accounts,
  comments,
  domainBlocks,
  reports,
  sessions,
  tracks,
  users,
} from "../db/schema/index.ts";
import * as deliver from "../federation/deliver/index.ts";
import { afterKeyset, encodeKeyset, paginate } from "../lib/cursor.ts";
import { AppError, notFound } from "../lib/errors.ts";
import { toComment, toTracks, toUser, trackWithUser } from "../present/index.ts";
import type { Viewer } from "./auth/sessions.ts";
import { findTrack } from "./tracks/find.ts";
import { userRef } from "./users/find.ts";

export async function createReport(app: App, reporterId: string, input: ReportCreate) {
  let targetUserId: string;
  if (input.targetType === "track")
    targetUserId = (await findTrack(app, input.targetId, reporterId)).track.userId;
  else {
    const table = input.targetType === "user" ? users : comments;
    const [row] = await app.db.select().from(table).where(eq(table.id, input.targetId));
    if (!row) throw notFound("reported");
    targetUserId = "userId" in row ? row.userId : row.id;
  }
  const [report] = await app.db
    .insert(reports)
    .values({
      reporterId,
      targetUserId,
      targetType: input.targetType,
      trackId: input.targetType === "track" ? input.targetId : null,
      commentId: input.targetType === "comment" ? input.targetId : null,
      reason: input.reason,
      details: input.details,
    })
    .returning({ id: reports.id });
  if (!report) throw new Error("insert returned nothing");
  return report;
}

async function present(app: App, rows: (typeof reports.$inferSelect)[]) {
  const pick = (ids: (string | null)[]) => ids.filter((id): id is string => id !== null);
  const userIds = pick(rows.flatMap((r) => [r.reporterId, r.targetUserId]));
  const people = userIds.length
    ? await app.db.select().from(users).where(inArray(users.id, userIds))
    : [];
  const trackIds = pick(rows.map((r) => r.trackId));
  const trackRows = trackIds.length
    ? await app.db
        .select(trackWithUser)
        .from(tracks)
        .innerJoin(users, eq(users.id, tracks.userId))
        .where(inArray(tracks.id, trackIds))
    : [];
  const commentIds = pick(rows.map((r) => r.commentId));
  const commentRows = commentIds.length
    ? await app.db
        .select({ comment: comments, user: users })
        .from(comments)
        .innerJoin(users, eq(users.id, comments.userId))
        .where(inArray(comments.id, commentIds))
    : [];
  const presented = await toTracks(app, trackRows, null);
  const person = (id: string | null) => {
    const row = people.find((user) => user.id === id);
    return row ? toUser(app.config, row) : null;
  };
  return rows.map((r) => {
    const comment = commentRows.find((c) => c.comment.id === r.commentId);
    return {
      id: r.id,
      reporter: person(r.reporterId),
      targetType: r.targetType,
      targetUser: person(r.targetUserId),
      track: presented.find((t) => t.id === r.trackId) ?? null,
      comment: comment ? toComment(app.config, comment, { id: "", isModerator: true }, "") : null,
      reason: r.reason,
      details: r.details,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
    };
  });
}

export async function listReports(
  app: App,
  {
    cursor,
    limit,
    status,
  }: { cursor?: string; limit: number; status: "open" | "resolved" | "dismissed" },
) {
  const rows = await app.db
    .select()
    .from(reports)
    .where(and(eq(reports.status, status), afterKeyset(cursor, reports.createdAt, reports.id)))
    .orderBy(desc(reports.createdAt), desc(reports.id))
    .limit(limit + 1);
  const { items, nextCursor } = paginate(rows, limit, (r) =>
    encodeKeyset({ at: r.createdAt, id: r.id }),
  );
  return { items: await present(app, items), nextCursor };
}

export async function updateReport(
  app: App,
  id: string,
  status: "open" | "resolved" | "dismissed",
) {
  const [row] = await app.db.update(reports).set({ status }).where(eq(reports.id, id)).returning();
  const [report] = row ? await present(app, [row]) : [];
  if (!report) throw notFound("report");
  return report;
}

/** Like findUser, but also finds suspended people. */
async function anyUser(app: App, ref: string) {
  const [user] = await app.db
    .select()
    .from(users)
    .where(and(userRef(app, ref), isNull(users.deletedAt)));
  if (!user || user.kind === "instance") throw notFound("user");
  return user;
}

export async function suspend(app: App, moderator: Viewer, ref: string) {
  const user = await anyUser(app, ref);
  const [account] = await app.db.select().from(accounts).where(eq(accounts.userId, user.id));
  if (user.id === moderator.id) throw new AppError("forbidden", t("errors.suspendSelf"));
  if (account && account.role !== "user" && moderator.role !== "admin") {
    throw new AppError("forbidden", t("errors.suspendModerator"));
  }
  await app.db
    .update(users)
    .set({ suspendedAt: new Date(), suspendedByDomain: false })
    .where(eq(users.id, user.id));
  await app.db.delete(sessions).where(eq(sessions.userId, user.id));
}

export async function unsuspend(app: App, ref: string) {
  const user = await anyUser(app, ref);
  if (user.suspendedByDomain) throw new AppError("conflict", t("errors.serverIsBlocked"));
  await app.db.update(users).set({ suspendedAt: null }).where(eq(users.id, user.id));
}

export async function listSuspended(
  app: App,
  { cursor, limit }: { cursor?: string; limit: number },
) {
  const rows = await app.db
    .select()
    .from(users)
    .where(
      and(
        isNotNull(users.suspendedAt),
        eq(users.suspendedByDomain, false),
        isNull(users.deletedAt),
        afterKeyset(cursor, users.suspendedAt, users.id),
      ),
    )
    .orderBy(desc(users.suspendedAt), desc(users.id))
    .limit(limit + 1);
  const { items, nextCursor } = paginate(rows, limit, (u) =>
    encodeKeyset({ at: u.suspendedAt ?? u.createdAt, id: u.id }),
  );
  return { items: items.map((u) => toUser(app.config, u)), nextCursor };
}

export async function setRole(
  app: App,
  admin: Viewer,
  ref: string,
  role: "user" | "moderator" | "admin",
) {
  const user = await anyUser(app, ref);
  if (user.domain) throw new AppError("validation_failed", t("errors.roleOnlyLocal"));
  if (user.id === admin.id) throw new AppError("forbidden", t("errors.roleOwn"));
  await app.db.update(accounts).set({ role }).where(eq(accounts.userId, user.id));
}

/** The domain itself and every parent domain, since a block covers subdomains. */
const withParents = (host: string) => {
  const parts = host.toLowerCase().replace(/:\d+$/, "").split(".");
  return [host.toLowerCase(), ...parts.map((_, i) => parts.slice(i).join("."))];
};

export async function isDomainBlocked(app: App, host: string): Promise<boolean> {
  const [row] = await app.db
    .select()
    .from(domainBlocks)
    .where(inArray(domainBlocks.domain, withParents(host)))
    .limit(1);
  return row !== undefined;
}

export async function listDomainBlocks(app: App) {
  const rows = await app.db.select().from(domainBlocks).orderBy(domainBlocks.domain);
  return { items: rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })) };
}

/**
 * Whether a block of this domain covers a person. Their handle can name another
 * domain than the server that they are on, so both count.
 */
const coveredBy = (domain: SQL) => {
  const covers = (host: SQL) =>
    sql`(${host} = ${domain} or right('.' || split_part(${host}, ':', 1), length(${domain}) + 1) = '.' || ${domain})`;
  return sql`(${covers(sql`${users.domain}`)} or ${covers(sql`split_part(${users.apId}, '/', 3)`)})`;
};

export async function blockDomain(app: App, domain: string, reason: string) {
  if (domain === app.config.domain)
    throw new AppError("validation_failed", t("errors.blockOwnServer"));
  const [row] = await app.db
    .insert(domainBlocks)
    .values({ domain, reason })
    .onConflictDoUpdate({ target: domainBlocks.domain, set: { reason } })
    .returning();
  if (!row) throw new Error("insert returned nothing");
  const hidden = await app.db
    .update(users)
    .set({ suspendedAt: new Date(), suspendedByDomain: true })
    .where(and(coveredBy(sql`${domain}::text`), isNull(users.suspendedAt)))
    .returning({ id: users.id });
  await deliver.rejectFollowers(
    app,
    hidden.map((user) => user.id),
  );
  return { ...row, createdAt: row.createdAt.toISOString() };
}

export async function unblockDomain(app: App, domain: string) {
  const [gone] = await app.db
    .delete(domainBlocks)
    .where(eq(domainBlocks.domain, domain))
    .returning();
  if (!gone) throw notFound("domainBlock");
  await app.db
    .update(users)
    .set({ suspendedAt: null, suspendedByDomain: false })
    .where(
      and(
        coveredBy(sql`${domain}::text`),
        eq(users.suspendedByDomain, true),
        // Another block, of a parent domain for example, still holds.
        sql`not exists (select 1 from ${domainBlocks} where ${coveredBy(sql`${domainBlocks.domain}`)})`,
      ),
    );
}
