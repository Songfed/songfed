import { sql } from "drizzle-orm";
import { boolean, check, pgTable, text } from "drizzle-orm/pg-core";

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
  },
  (t) => [check("instance_settings_one_row", sql`${t.id}`)],
);
