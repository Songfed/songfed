import { and, sql } from "drizzle-orm";

import { tracks, users } from "../../db/schema/index.ts";
import { normalizeTag } from "../../lib/text.ts";

export type ListInput = {
  cursor?: string;
  limit: number;
  tag?: string;
  genre?: string;
  scope: "all" | "local";
};

export const filters = ({ tag, genre, scope }: ListInput) =>
  and(
    tag ? sql`${tracks.tags} @> array[${normalizeTag(tag) ?? ""}]::text[]` : undefined,
    genre ? sql`lower(${tracks.genre}) = ${genre.toLowerCase()}` : undefined,
    scope === "local" ? sql`${users.domain} is null` : undefined,
  );
