import { domainToASCII } from "node:url";

import { t } from "@app/i18n/node";
import { and, inArray, isNotNull, isNull, sql } from "drizzle-orm";

import type { App } from "../app.ts";
import { domainBlocks, users } from "../db/schema/index.ts";
import * as deliver from "../federation/deliver/index.ts";
import { readColumns, toCsv } from "../lib/csv.ts";
import { invalidField } from "../lib/errors.ts";
import { withParents } from "./domain-blocks.ts";

/** Blocked servers, in the format of Mastodon's own export. */
export async function exportDomainBlocks(app: App) {
  const rows = await app.db.select().from(domainBlocks).orderBy(domainBlocks.domain);

  return {
    csv: toCsv([
      ["#domain", "#severity", "#reject_media", "#reject_reports", "#public_comment", "#obfuscate"],
      ...rows.map((row) => [row.domain, "suspend", "true", "true", row.reason, "false"]),
    ]),
  };
}

/**
 * Blocks every server in a list. Mastodon can also only limit a server, which doesn't exist
 * here. Those are left out, because blocking them would be more than the list asks for.
 */
export async function importDomainBlocks(app: App, csv: string) {
  const rows = readColumns(csv, ["domain", "severity", "public_comment"]);
  const wanted = new Map<string, string>();

  for (const row of rows) {
    const domain = domainToASCII(row.domain.toLowerCase());
    const blocks = row.severity === "" || row.severity.toLowerCase() === "suspend";

    if (blocks && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain) && domain !== app.config.domain) {
      wanted.set(domain, row.public_comment.slice(0, 500));
    }
  }

  if (rows.length === 0) {
    throw invalidField("csv", t("errors.noServers"));
  }

  let added = 0;
  const all = [...wanted].map(([domain, reason]) => ({ domain, reason }));

  for (let i = 0; i < all.length; i += 1000) {
    const saved = await app.db
      .insert(domainBlocks)
      .values(all.slice(i, i + 1000))
      .onConflictDoNothing()
      .returning({ domain: domainBlocks.domain });

    added += saved.length;
  }

  await hidePeopleOf(app, new Set(wanted.keys()));

  return { added, known: wanted.size - added, skipped: rows.length - wanted.size };
}

/** Like the end of blockDomain, but looks at everyone once instead of once for each server. */
async function hidePeopleOf(app: App, blocked: Set<string>) {
  const host = sql<string>`split_part(${users.apId}, '/', 3)`;
  const known = await app.db
    .selectDistinct({ domain: users.domain, host })
    .from(users)
    .where(isNotNull(users.domain));
  const isBlocked = (name: string) => withParents(name).some((domain) => blocked.has(domain));
  const names = [...new Set(known.flatMap((row) => [row.domain ?? "", row.host]))].filter(
    isBlocked,
  );

  for (let i = 0; i < names.length; i += 1000) {
    const some = names.slice(i, i + 1000);
    const hidden = await app.db
      .update(users)
      .set({ suspendedAt: new Date(), suspendedByDomain: true })
      .where(
        and(
          isNull(users.suspendedAt),
          sql`(${inArray(users.domain, some)} or ${and(isNotNull(users.domain), inArray(host, some))})`,
        ),
      )
      .returning({ id: users.id });

    await deliver.rejectFollowers(
      app,
      hidden.map((user) => user.id),
    );
  }
}
