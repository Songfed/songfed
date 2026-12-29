import { eq } from "drizzle-orm";

import type { App } from "../app.ts";
import { history } from "../db/schema/index.ts";

export async function clearHistory(app: App, userId: string) {
  await app.db.delete(history).where(eq(history.userId, userId));
}
