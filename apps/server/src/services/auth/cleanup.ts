import { lt } from "drizzle-orm";

import type { App } from "../../app.ts";
import { emailTokens, sessions } from "../../db/schema/index.ts";

export async function deleteExpired(app: App) {
  await app.db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  await app.db.delete(emailTokens).where(lt(emailTokens.expiresAt, new Date()));
}
