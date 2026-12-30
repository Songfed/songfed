import { sql } from "drizzle-orm";
import { index, integer, jsonb, pgTable, text } from "drizzle-orm/pg-core";

import { createdAt, id, time } from "./columns.ts";

export const jobs = pgTable(
  "jobs",
  {
    id: id(),
    type: text("type").notNull(),
    payload: jsonb("payload").notNull(),
    /** At most one waiting job per key. */
    dedupeKey: text("dedupe_key").unique(),
    attempts: integer("attempts").notNull().default(0),
    runAt: time("run_at").notNull().defaultNow(),
    failedAt: time("failed_at"),
    lastError: text("last_error"),
    createdAt: createdAt(),
  },
  (t) => [
    index("jobs_ready")
      .on(t.type, t.runAt)
      .where(sql`${t.failedAt} is null`),
    index("jobs_imports")
      .on(sql`(${t.payload}->>'userId')`)
      .where(sql`${t.type} = 'import-follow'`),
  ],
);
