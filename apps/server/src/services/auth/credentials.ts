import { t } from "@app/i18n/node";
import { and, eq, ne } from "drizzle-orm";

import type { App } from "../../app.ts";
import { accounts, emailTokens, sessions } from "../../db/schema/index.ts";
import { hashPassword, sha256, verifyPassword } from "../../lib/crypto.ts";
import { AppError, invalidField, isUniqueViolation } from "../../lib/errors.ts";
import { sendVerification } from "./email-links.ts";

async function requirePassword(app: App, userId: string, password: string, field: string) {
  const [account] = await app.db.select().from(accounts).where(eq(accounts.userId, userId));

  if (!account || !(await verifyPassword(account.passwordHash, password))) {
    throw invalidField(field, t("errors.wrongPassword"));
  }
}

export async function changePassword(
  app: App,
  userId: string,
  current: string,
  next: string,
  token: string,
) {
  await requirePassword(app, userId, current, "currentPassword");
  const passwordHash = await hashPassword(next);

  await app.db.transaction(async (tx) => {
    await tx.update(accounts).set({ passwordHash }).where(eq(accounts.userId, userId));
    await tx
      .delete(sessions)
      .where(and(eq(sessions.userId, userId), ne(sessions.tokenHash, sha256(token))));
    await tx
      .delete(emailTokens)
      .where(and(eq(emailTokens.userId, userId), eq(emailTokens.purpose, "reset")));
  });
}

export async function changeEmail(app: App, userId: string, password: string, email: string) {
  await requirePassword(app, userId, password, "password");

  try {
    await app.db.transaction(async (tx) => {
      await tx
        .update(accounts)
        .set({ email, emailVerifiedAt: null })
        .where(eq(accounts.userId, userId));
      await tx.delete(emailTokens).where(eq(emailTokens.userId, userId));
    });
  } catch (error) {
    if (isUniqueViolation(error, "accounts_email")) {
      const message = t("errors.emailUsed");

      throw new AppError("conflict", message, { fields: { email: message } });
    }

    throw error;
  }

  if (app.mailer.enabled) {
    await sendVerification(app, userId);
  }
}
