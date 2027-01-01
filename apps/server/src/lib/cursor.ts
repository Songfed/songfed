import { t } from "@app/i18n/node";
import { type SQL, sql } from "drizzle-orm";

import { AppError } from "./errors.ts";
import { isUuid } from "./text.ts";

const bad = () => new AppError("validation_failed", t("errors.badPageLink"));

/** What every paged list takes. */
export type PageInput = { cursor?: string; limit: number };

/** A position in a list sorted by time, then id, both descending. */
export type Keyset = { at: Date; id: string };

export const encodeKeyset = ({ at, id }: Keyset) =>
  Buffer.from(`${at.getTime()}.${id}`).toString("base64url");

export function decodeKeyset(cursor: string | undefined): Keyset | null {
  if (!cursor) {
    return null;
  }

  const [time = "", id = ""] = Buffer.from(cursor, "base64url").toString().split(".");

  if (!/^-?\d{1,15}$/.test(time) || !isUuid(id)) {
    throw bad();
  }

  return { at: new Date(Number(time)), id };
}

/** SQL for "after the cursor" with the given time and id columns. */
export function afterKeyset(
  cursor: string | undefined,
  at: unknown,
  id: unknown,
  direction: "older" | "newer" = "older",
): SQL | undefined {
  const key = decodeKeyset(cursor);

  if (!key) {
    return undefined;
  }

  const operator = sql.raw(direction === "older" ? "<" : ">");

  return sql`(${at}, ${id}) ${operator} (${key.at.toISOString()}::timestamptz, ${key.id}::uuid)`;
}

export const encodeOffset = (offset: number) => Buffer.from(`o${offset}`).toString("base64url");
export function decodeOffset(cursor: string | undefined): number {
  if (!cursor) {
    return 0;
  }

  const match = /^o(\d{1,6})$/.exec(Buffer.from(cursor, "base64url").toString());

  if (!match) {
    throw bad();
  }

  return Number(match[1]);
}

/** Splits rows fetched with `limit + 1` into a page and its next cursor. */
export function paginate<T>(rows: T[], limit: number, cursorOf: (last: T) => string) {
  const items = rows.slice(0, limit);
  const last = items.at(-1);

  return { items, nextCursor: rows.length > limit && last ? cursorOf(last) : null };
}
