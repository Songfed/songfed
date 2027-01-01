import { and, eq, isNull } from "drizzle-orm";

import type { App } from "../../app.ts";
import { users } from "../../db/schema/index.ts";
import { isUuid } from "../../lib/text.ts";

/** A person of this server, also when suspended or deleted. */
export async function findLocal(app: App, id: string) {
  if (!isUuid(id)) {
    return null;
  }

  const [user] = await app.db
    .select()
    .from(users)
    .where(and(eq(users.id, id), isNull(users.domain)));

  return user ?? null;
}

export async function activeLocal(app: App, id: string) {
  const user = await findLocal(app, id);

  return user && !user.deletedAt && !user.suspendedAt ? user : null;
}
