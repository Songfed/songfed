import { type Flag, Note } from "@fedify/vocab";
import { eq } from "drizzle-orm";

import type { App } from "../../app.ts";
import { comments, reports, users } from "../../db/schema/index.ts";
import { isUuid } from "../../lib/text.ts";
import type { UserRow } from "../../present/index.ts";
import { type Ctx, knownTrack, localUser, sender } from "./context.ts";

type Target = { user: UserRow | null; trackId: string | null; commentId: string | null };

/** A report from another server. It names the person, and often the track or comment too. */
export async function onFlag(app: App, ctx: Ctx, flag: Flag) {
  const reporter = await sender(app, ctx, flag);

  if (!reporter) {
    return;
  }

  const { user, trackId, commentId } = await findTarget(app, ctx, flag.objectIds);

  if (!user) {
    return;
  }

  await app.db.insert(reports).values({
    reporterId: reporter.id,
    targetUserId: user.id,
    trackId,
    commentId: trackId ? null : commentId,
    targetType: targetType(trackId, commentId),
    reason: "other",
    details: (flag.content?.toString() ?? "").slice(0, 2000),
  });
}

function targetType(trackId: string | null, commentId: string | null) {
  if (trackId) {
    return "track";
  }

  return commentId ? "comment" : "user";
}

/** The first person, track and comment of ours among the reported addresses. */
async function findTarget(app: App, ctx: Ctx, ids: URL[]): Promise<Target> {
  const target: Target = { user: null, trackId: null, commentId: null };

  for (const id of ids) {
    target.user ??= await localUser(app, ctx, id);

    const track = await knownTrack(app, ctx, id);

    if (track && !track.apId) {
      target.trackId ??= track.id;
      target.user ??=
        (await app.db.select().from(users).where(eq(users.id, track.userId)))[0] ?? null;
    }

    const parsed = ctx.parseUri(id);

    if (parsed?.type === "object" && parsed.class === Note && isUuid(parsed.values.id)) {
      const [row] = await app.db
        .select({ id: comments.id, user: users })
        .from(comments)
        .innerJoin(users, eq(users.id, comments.userId))
        .where(eq(comments.id, parsed.values.id));

      if (row) {
        target.commentId ??= row.id;
      }

      target.user ??= row?.user ?? null;
    }
  }

  return target;
}
