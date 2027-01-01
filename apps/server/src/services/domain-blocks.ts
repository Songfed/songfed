import { t } from "@app/i18n/node";
import { and, eq, inArray, isNull, type SQL, sql } from "drizzle-orm";

import type { App } from "../app.ts";
import { inserted } from "../db/index.ts";
import { domainBlocks, users } from "../db/schema/index.ts";
import * as deliver from "../federation/deliver/index.ts";
import { AppError, notFound } from "../lib/errors.ts";

/** The domain itself and every parent domain, since a block covers subdomains. */
export const withParents = (host: string) => {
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
  if (domain === app.config.domain) {
    throw new AppError("validation_failed", t("errors.blockOwnServer"));
  }

  const row = inserted(
    await app.db
      .insert(domainBlocks)
      .values({ domain, reason })
      .onConflictDoUpdate({ target: domainBlocks.domain, set: { reason } })
      .returning(),
  );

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

  if (!gone) {
    throw notFound("domainBlock");
  }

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
