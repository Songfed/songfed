import type { ReportCreate } from "@app/contract";
import { and, desc, eq, inArray } from "drizzle-orm";

import type { App } from "../../app.ts";
import { inserted } from "../../db/index.ts";
import { comments, reports, users } from "../../db/schema/index.ts";
import { afterKeyset, encodeKeyset, type PageInput, paginate } from "../../lib/cursor.ts";
import { notFound } from "../../lib/errors.ts";
import { toComment, toTracks, toUser } from "../../present/index.ts";
import { commentsById, tracksById } from "../by-id.ts";
import { findTrack } from "../tracks/find.ts";

export async function createReport(app: App, reporterId: string, input: ReportCreate) {
  let targetUserId: string;

  if (input.targetType === "track") {
    targetUserId = (await findTrack(app, input.targetId, reporterId)).track.userId;
  } else {
    const table = input.targetType === "user" ? users : comments;
    const [row] = await app.db.select().from(table).where(eq(table.id, input.targetId));

    if (!row) {
      throw notFound("reported");
    }

    targetUserId = "userId" in row ? row.userId : row.id;
  }

  const report = inserted(
    await app.db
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
      .returning({ id: reports.id }),
  );

  return report;
}

async function present(app: App, rows: (typeof reports.$inferSelect)[]) {
  const pick = (ids: (string | null)[]) => ids.filter((id): id is string => id !== null);
  const userIds = pick(rows.flatMap((report) => [report.reporterId, report.targetUserId]));
  const people = userIds.length
    ? await app.db.select().from(users).where(inArray(users.id, userIds))
    : [];
  const trackIds = pick(rows.map((report) => report.trackId));
  const trackRows = await tracksById(app, trackIds);
  const commentIds = pick(rows.map((report) => report.commentId));
  const commentRows = await commentsById(app, commentIds);
  const presented = await toTracks(app, trackRows, null);
  const person = (id: string | null) => {
    const row = people.find((user) => user.id === id);

    return row ? toUser(app.config, row) : null;
  };

  return rows.map((report) => {
    const comment = commentRows.find((row) => row.comment.id === report.commentId);

    return {
      id: report.id,
      reporter: person(report.reporterId),
      targetType: report.targetType,
      targetUser: person(report.targetUserId),
      track: presented.find((track) => track.id === report.trackId) ?? null,
      comment: comment ? toComment(app.config, comment, { id: "", isModerator: true }, "") : null,
      reason: report.reason,
      details: report.details,
      status: report.status,
      createdAt: report.createdAt.toISOString(),
    };
  });
}

export async function listReports(
  app: App,
  { cursor, limit, status }: PageInput & { status: "open" | "resolved" | "dismissed" },
) {
  const rows = await app.db
    .select()
    .from(reports)
    .where(and(eq(reports.status, status), afterKeyset(cursor, reports.createdAt, reports.id)))
    .orderBy(desc(reports.createdAt), desc(reports.id))
    .limit(limit + 1);
  const { items, nextCursor } = paginate(rows, limit, (report) =>
    encodeKeyset({ at: report.createdAt, id: report.id }),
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

  if (!report) {
    throw notFound("report");
  }

  return report;
}
