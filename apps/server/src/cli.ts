import { parseArgs } from "node:util";

import { eq } from "drizzle-orm";

import { loadConfig } from "./config.ts";
import { createApp } from "./create-app.ts";
import { runMigrations } from "./db/index.ts";
import { accounts, sessions } from "./db/schema/index.ts";
import { hashPassword, randomToken } from "./lib/crypto.ts";
import { AppError } from "./lib/errors.ts";
import { createAccount } from "./services/auth/accounts.ts";
import { findUser } from "./services/users/find.ts";

const USAGE = `Usage: pnpm --filter @app/server cli <command>

  migrate                                       Update the database
  create-user <username> <email> [--role admin] Create an account and print its password
  set-role <username> <user|moderator|admin>    Change a role
  reset-password <username>                     Set and print a new password
`;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { role: { type: "string" } },
});

const [command, name = "", extra = ""] = positionals;
const isRole = (value: string): value is "user" | "moderator" | "admin" =>
  ["user", "moderator", "admin"].includes(value);
const config = { ...loadConfig(), LOG_LEVEL: "warn" as const };

async function main(): Promise<number> {
  if (command === "migrate") {
    await runMigrations(config.DATABASE_URL);
    console.log("The database is up to date.");

    return 0;
  }

  const role = values.role ?? "user";
  const valid =
    (command === "create-user" && name && extra && isRole(role)) ||
    (command === "set-role" && name && isRole(extra)) ||
    (command === "reset-password" && name);

  if (!valid) {
    console.error(USAGE);

    return 1;
  }

  const { app, stop } = await createApp(config);

  try {
    const password = randomToken(12);

    if (command === "create-user") {
      await createAccount(
        app,
        { username: name.toLowerCase(), email: extra, password },
        { role: role as "user", verified: true, allowReserved: true },
      );
      console.log(`Created @${name.toLowerCase()} with password ${password}`);
    } else {
      const user = await findUser(app, name);

      if (command === "set-role") {
        await app.db
          .update(accounts)
          .set({ role: extra as "user" })
          .where(eq(accounts.userId, user.id));
        console.log(`@${user.username} is now ${extra}.`);
      } else {
        await app.db
          .update(accounts)
          .set({ passwordHash: await hashPassword(password) })
          .where(eq(accounts.userId, user.id));
        // Whoever knew the old one is signed out.
        await app.db.delete(sessions).where(eq(sessions.userId, user.id));
        console.log(`New password for @${user.username}: ${password}`);
      }
    }

    return 0;
  } catch (error) {
    if (!(error instanceof AppError)) {
      throw error;
    }

    console.error(error.message);

    return 1;
  } finally {
    await stop();
  }
}
process.exit(await main());
