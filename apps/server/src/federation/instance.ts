import { and, eq, ne } from "drizzle-orm";

import type { App } from "../app.ts";
import { users } from "../db/schema/index.ts";
import { getSettings } from "../services/settings.ts";
import { createKeys } from "../services/users/keys.ts";

/** The server's own actor. It signs requests that no person makes. */
export const INSTANCE_ACTOR_ID = "00000000-0000-4000-8000-000000000001";

/** Creates it on the first start. Later starts only give it the server's current name. */
export async function ensureInstanceActor(app: App) {
  const { name } = await getSettings(app);

  await app.db.transaction(async (tx) => {
    const [created] = await tx
      .insert(users)
      .values({
        id: INSTANCE_ACTOR_ID,
        username: "instance",
        kind: "instance",
        displayName: name,
      })
      .onConflictDoNothing()
      .returning();

    if (created) {
      await createKeys(tx, created.id);
    } else {
      await tx
        .update(users)
        .set({ displayName: name })
        .where(and(eq(users.id, INSTANCE_ACTOR_ID), ne(users.displayName, name)));
    }
  });
}
