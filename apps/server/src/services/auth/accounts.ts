import { t } from "@app/i18n/node";
import { and, eq, isNull, sql } from "drizzle-orm";

import type { App } from "../../app.ts";
import { accounts, users } from "../../db/schema/index.ts";
import { hashPassword, verifyPassword } from "../../lib/crypto.ts";
import { AppError, invalidField, isUniqueViolation } from "../../lib/errors.ts";
import { hasTerms } from "../policies.ts";
import { getSettings } from "../settings.ts";
import { createKeys, makeKeys } from "../users/keys.ts";
import { sendVerification } from "./email-links.ts";
import { createSession } from "./sessions.ts";

const RESERVED = new Set([
  "admin",
  "administrator",
  "root",
  "support",
  "help",
  "about",
  "api",
  "ap",
  "media",
  "instance",
  "moderator",
  "mod",
  "staff",
  "official",
  "system",
  "security",
  "abuse",
  "postmaster",
  "me",
]);

export type Registration = {
  username: string;
  email: string;
  password: string;
  displayName?: string;
};

export async function createAccount(
  app: App,
  input: Registration,
  options: {
    role?: "user" | "moderator" | "admin";
    verified?: boolean;
    allowReserved?: boolean;
    acceptedTerms?: boolean;
  } = {},
) {
  if (RESERVED.has(input.username) && !options.allowReserved) {
    throw invalidField("username", t("errors.usernameReserved"));
  }

  // Slow, so not inside the transaction, where it would hold a database connection.
  const [passwordHash, keys] = await Promise.all([hashPassword(input.password), makeKeys()]);

  try {
    return await app.db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ username: input.username, displayName: input.displayName ?? "" })
        .returning();

      if (!user) {
        throw new Error("insert returned nothing");
      }

      await tx.insert(accounts).values({
        userId: user.id,
        email: input.email,
        passwordHash,
        role: options.role ?? "user",
        emailVerifiedAt: options.verified ? new Date() : null,
        termsAcceptedAt: options.acceptedTerms ? new Date() : null,
      });
      await createKeys(tx, user.id, keys);

      return user;
    });
  } catch (error) {
    if (isUniqueViolation(error, "users_local_username")) {
      throw new AppError("conflict", t("errors.usernameTaken"), {
        fields: { username: t("errors.usernameTaken") },
      });
    }

    if (isUniqueViolation(error, "accounts_email")) {
      const message = t("errors.emailExists");

      throw new AppError("conflict", message, { fields: { email: message } });
    }

    throw error;
  }
}

export async function register(app: App, input: Registration & { acceptTerms?: boolean }) {
  if (!(await getSettings(app)).registrationOpen) {
    throw new AppError("registration_closed", t("errors.registrationClosed"));
  }

  const acceptedTerms = await hasTerms(app);

  if (acceptedTerms && !input.acceptTerms) {
    throw invalidField("acceptTerms", t("errors.acceptTerms"));
  }

  const user = await createAccount(app, input, { acceptedTerms });

  if (app.mailer.enabled) {
    await sendVerification(app, user.id);
  }

  return { userId: user.id, token: await createSession(app, user.id) };
}

export async function login(app: App, login: string, password: string) {
  const name = login.replace(/^@/, "").toLowerCase();
  const [row] = await app.db
    .select()
    .from(accounts)
    .innerJoin(users, eq(users.id, accounts.userId))
    .where(
      name.includes("@")
        ? sql`lower(${accounts.email}) = ${name}`
        : and(eq(users.username, name), isNull(users.domain)),
    );
  const ok = await verifyPassword(row?.accounts.passwordHash, password);

  if (!row || !ok) {
    throw new AppError("invalid_credentials", t("errors.wrongLogin"));
  }

  if (row.users.suspendedAt) {
    throw new AppError("forbidden", t("errors.suspended"));
  }

  return { userId: row.users.id, token: await createSession(app, row.users.id) };
}
