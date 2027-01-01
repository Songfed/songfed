import { fileURLToPath } from "node:url";

import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

import * as schema from "./schema/index.ts";

export function connect(url: string, max: number) {
  const client = postgres(url, {
    max,
    onnotice: () => {},
    connection: {
      // A query or transaction that hangs must not keep its connection from everyone else.
      statement_timeout: 60_000,
      idle_in_transaction_session_timeout: 60_000,
    },
  });

  return { client, db: drizzle(client, { schema }) };
}

export type Db = ReturnType<typeof connect>["db"];
/** The database, or a transaction on it. */
export type Tx = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

/** The row of an insert with `returning()` that can't be refused quietly. */
export function inserted<T>([row]: T[]): T {
  if (!row) {
    throw new Error("insert returned nothing");
  }

  return row;
}

export async function runMigrations(url: string) {
  const client = postgres(url, { max: 1, onnotice: () => {} });

  try {
    // Several instances may start at once; let one migrate at a time.
    await client`select pg_advisory_lock(727274)`;
    await migrate(drizzle(client), {
      migrationsFolder: fileURLToPath(new URL("../../migrations", import.meta.url)),
    });
  } finally {
    await client.end();
  }
}
