import { and, asc, eq, isNull, ne } from "drizzle-orm";

import type { App } from "../app.ts";
import { accounts, users } from "../db/schema/index.ts";
import { toUser } from "../present/index.ts";

/** The people who run this server, admins first. */
export async function listTeam(app: App) {
  const rows = await app.db
    .select({ user: users, role: accounts.role })
    .from(accounts)
    .innerJoin(users, eq(users.id, accounts.userId))
    .where(and(ne(accounts.role, "user"), isNull(users.deletedAt)))
    .orderBy(asc(accounts.role), asc(users.createdAt), asc(users.id));

  return {
    items: rows.map((row) => ({
      user: toUser(app.config, row.user),
      role: row.role as "moderator" | "admin",
    })),
  };
}
