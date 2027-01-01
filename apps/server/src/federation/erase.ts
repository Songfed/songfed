import { eq } from "drizzle-orm";

import type { App } from "../app.ts";
import { users } from "../db/schema/index.ts";
import type { UserRow } from "../present/index.ts";
import { eraseContent } from "../services/users/erase.ts";
import type { Ctx } from "./objects.ts";
import { failedStatus, signedLoader } from "./remote/loaders.ts";

/** Forgets a remote person whose account is gone. The row stays to refuse late activities. */
export async function eraseRemoteUser(app: App, user: UserRow) {
  if (!user.domain) {
    return;
  }

  await eraseContent(app, user.id);
}

/**
 * After an inbox answered 410 Gone. That can be a passing mistake in the other
 * server's setup, and forgetting someone can't be undone, so ask for them first.
 */
export async function eraseIfGone(app: App, ctx: Ctx, ids: readonly URL[]) {
  for (const { href } of ids) {
    const [user] = await app.db.select().from(users).where(eq(users.apId, href));

    if (!user || user.deletedAt) {
      continue;
    }

    const load = await signedLoader(ctx);
    const status = await load(href).then(() => 200, failedStatus);

    if (status === 410) {
      await eraseRemoteUser(app, user);
    }
  }
}
