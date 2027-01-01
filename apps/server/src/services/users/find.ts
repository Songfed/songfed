import { and, eq, isNull, type SQL, sql } from "drizzle-orm";

import type { App } from "../../app.ts";
import { users } from "../../db/schema/index.ts";
import { notFound } from "../../lib/errors.ts";
import { isUuid } from "../../lib/text.ts";
import { activeUser, type UserRow } from "../../present/index.ts";

/** A condition for an id, `alice`, `@alice`, `alice@this.server` or `bob@other.example`. */
export function userRef(app: App, ref: string): SQL {
  if (isUuid(ref.toLowerCase())) {
    return eq(users.id, ref.toLowerCase());
  }

  const [name = "", domain] = ref.replace(/^@/, "").toLowerCase().split("@");

  if (!domain || domain === app.config.domain) {
    return and(sql`${users.username} = ${name}`, isNull(users.domain)) as SQL;
  }

  // Remote usernames keep their case for display.
  return and(sql`lower(${users.username}) = ${name}`, eq(users.domain, domain)) as SQL;
}

export async function findUser(app: App, ref: string): Promise<UserRow> {
  const [user] = await app.db
    .select()
    .from(users)
    .where(and(userRef(app, ref), activeUser))
    .limit(1);

  if (!user) {
    throw notFound("user");
  }

  return user;
}
