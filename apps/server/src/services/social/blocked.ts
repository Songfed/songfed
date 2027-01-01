import { t } from "@app/i18n/node";
import { and, eq, or } from "drizzle-orm";

import type { App } from "../../app.ts";
import { blocks } from "../../db/schema/index.ts";
import { AppError } from "../../lib/errors.ts";

/** Throws when either person blocks the other. */
export async function assertNotBlocked(app: App, a: string, b: string) {
  if (await isBlocked(app, a, b)) {
    throw new AppError("forbidden", t("errors.blockedBetween"));
  }
}

export async function isBlocked(app: App, a: string, b: string) {
  const [row] = await app.db
    .select({ id: blocks.id })
    .from(blocks)
    .where(
      or(
        and(eq(blocks.blockerId, a), eq(blocks.blockedId, b)),
        and(eq(blocks.blockerId, b), eq(blocks.blockedId, a)),
      ),
    )
    .limit(1);

  return row !== undefined;
}
