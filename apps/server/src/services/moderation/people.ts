import { t } from "@app/i18n/node";
import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";

import type { App } from "../../app.ts";
import { accounts, sessions, users } from "../../db/schema/index.ts";
import { afterKeyset, encodeKeyset, type PageInput, paginate } from "../../lib/cursor.ts";
import { AppError, notFound } from "../../lib/errors.ts";
import { toUser } from "../../present/index.ts";
import type { Viewer } from "../auth/sessions.ts";
import { userRef } from "../users/find.ts";

/** Like findUser, but also finds suspended people. */
async function anyUser(app: App, ref: string) {
  const [user] = await app.db
    .select()
    .from(users)
    .where(and(userRef(app, ref), isNull(users.deletedAt)));

  if (!user || user.kind === "instance") {
    throw notFound("user");
  }

  return user;
}

export async function suspend(app: App, moderator: Viewer, ref: string) {
  const user = await anyUser(app, ref);
  const [account] = await app.db.select().from(accounts).where(eq(accounts.userId, user.id));

  if (user.id === moderator.id) {
    throw new AppError("forbidden", t("errors.suspendSelf"));
  }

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

  if (user.suspendedByDomain) {
    throw new AppError("conflict", t("errors.serverIsBlocked"));
  }

  await app.db.update(users).set({ suspendedAt: null }).where(eq(users.id, user.id));
}

export async function listSuspended(app: App, { cursor, limit }: PageInput) {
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
  const { items, nextCursor } = paginate(rows, limit, (user) =>
    encodeKeyset({ at: user.suspendedAt ?? user.createdAt, id: user.id }),
  );

  return { items: items.map((user) => toUser(app.config, user)), nextCursor };
}

export async function setRole(
  app: App,
  admin: Viewer,
  ref: string,
  role: "user" | "moderator" | "admin",
) {
  const user = await anyUser(app, ref);

  if (user.domain) {
    throw new AppError("validation_failed", t("errors.roleOnlyLocal"));
  }

  if (user.id === admin.id) {
    throw new AppError("forbidden", t("errors.roleOwn"));
  }

  await app.db.update(accounts).set({ role }).where(eq(accounts.userId, user.id));
}
