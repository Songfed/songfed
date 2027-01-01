import { sql } from "drizzle-orm";

import type { Tx } from "../../db/index.ts";
import { randomToken } from "../../lib/crypto.ts";
import { slugify } from "../../lib/text.ts";

/** Profile tabs in the web UI, at /@alice/likes and so on. */
export const RESERVED_SLUGS = new Set([
  "tracks",
  "sets",
  "reposts",
  "likes",
  "followers",
  "following",
]);

/** A slug that this user doesn't have yet. The unique index still has the last word. */
export async function freeSlug(
  tx: Tx,
  userId: string,
  title: string,
  table: "tracks" | "playlists" = "tracks",
) {
  const base =
    slugify(title) ||
    randomToken(6)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "") ||
    "untitled";
  const taken = await tx.execute<{ slug: string }>(
    sql`select slug from ${sql.identifier(table)} where user_id = ${userId} and (slug = ${base} or slug like ${`${base}-%`})`,
  );
  const slugs = new Set(taken.map((row) => row.slug));

  if (!slugs.has(base) && !RESERVED_SLUGS.has(base)) {
    return base;
  }

  for (let n = 2; n < 50; n++) {
    if (!slugs.has(`${base}-${n}`)) {
      return `${base}-${n}`;
    }
  }

  return `${base}-${randomToken(6)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "x")}`;
}
