import { sql } from "drizzle-orm";
import { boolean, check, date, pgTable, text } from "drizzle-orm/pg-core";

import { time } from "./columns.ts";

/** What an admin changed in the app: one row, where null means "as in the environment". */
export const instanceSettings = pgTable(
  "instance_settings",
  {
    id: boolean("id").primaryKey().default(true),
    name: text("name"),
    description: text("description"),
    /** Empty means that there is no contact address. */
    contactEmail: text("contact_email"),
    language: text("language"),
    /** Like #ff4a1c. */
    primaryColor: text("primary_color"),
    /** Next to the logo in the top bar. */
    showName: boolean("show_name"),
    registrationOpen: boolean("registration_open"),
    /** A storage key. */
    logo: text("logo"),
    /** The day this server began to count plays for each day. Not a setting: nobody changes it. */
    dailyPlaysSince: date("daily_plays_since")
      .notNull()
      .default(sql`(now() at time zone 'utc')::date`),
  },
  (t) => [check("instance_settings_one_row", sql`${t.id}`)],
);

/** The privacy policy and terms that an admin wrote. Without a row, the standard text counts. */
export const policies = pgTable("policies", {
  kind: text("kind").$type<"privacy" | "terms">().primaryKey(),
  /** Markdown. */
  text: text("text").notNull(),
  updatedAt: time("updated_at").notNull().defaultNow(),
});
