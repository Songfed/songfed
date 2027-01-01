import { currentLanguage, t, translator } from "@app/i18n/node";
import { and, eq, gt, sql } from "drizzle-orm";

import type { App } from "../../app.ts";
import { accounts, emailTokens, sessions } from "../../db/schema/index.ts";
import { hashPassword, randomToken, sha256 } from "../../lib/crypto.ts";
import { invalidField } from "../../lib/errors.ts";
import { getSettings } from "../settings.ts";

const VERIFY_HOURS = 48;
const RESET_HOURS = 1;

async function createEmailToken(
  app: App,
  userId: string,
  purpose: "verify" | "reset",
  email: string,
  hours: number,
) {
  const token = randomToken();

  await app.db.insert(emailTokens).values({
    tokenHash: sha256(token),
    userId,
    purpose,
    email,
    expiresAt: new Date(Date.now() + hours * 3_600_000),
  });

  return token;
}

/**
 * An email with one link. Whoever gets it is asking for it right now, so if they
 * never picked a language, the one of this request is theirs.
 */
async function sendLink(
  app: App,
  account: typeof accounts.$inferSelect,
  mail: "confirm" | "reset",
  path: string,
  hours: number,
) {
  const { name: server } = await getSettings(app);
  const t = translator(account.language ?? currentLanguage());
  const link = app.config.origin + path;

  await app.jobs.add("send-mail", {
    to: account.email,
    subject: t(`emails.${mail}.subject`, { server }),
    text: `${t(`emails.${mail}.body`, { server, link, count: hours })}\n`,
  });
}

export async function sendVerification(app: App, userId: string) {
  const [account] = await app.db.select().from(accounts).where(eq(accounts.userId, userId));

  if (!account || account.emailVerifiedAt) {
    return;
  }

  const token = await createEmailToken(app, userId, "verify", account.email, VERIFY_HOURS);

  await sendLink(app, account, "confirm", `/verify-email?token=${token}`, VERIFY_HOURS);
}

export async function requestPasswordReset(app: App, email: string) {
  const [account] = await app.db
    .select()
    .from(accounts)
    .where(sql`lower(${accounts.email}) = ${email.toLowerCase()}`);

  if (!account) {
    return;
  }

  const token = await createEmailToken(app, account.userId, "reset", account.email, RESET_HOURS);

  await sendLink(app, account, "reset", `/reset-password?token=${token}`, RESET_HOURS);
}

/** Deleting while reading makes each token work once. */
async function useToken(app: App, token: string, purpose: "verify" | "reset") {
  const [row] = await app.db
    .delete(emailTokens)
    .where(
      and(
        eq(emailTokens.tokenHash, sha256(token)),
        eq(emailTokens.purpose, purpose),
        gt(emailTokens.expiresAt, new Date()),
      ),
    )
    .returning();

  if (!row) {
    throw invalidField("token", t("errors.linkExpired"));
  }

  return row;
}

export async function confirmPasswordReset(app: App, token: string, password: string) {
  const { userId, email } = await useToken(app, token, "reset");
  const passwordHash = await hashPassword(password);

  await app.db.transaction(async (tx) => {
    // Reaching the inbox also proves the address.
    await tx
      .update(accounts)
      .set({ passwordHash, emailVerifiedAt: new Date() })
      .where(and(eq(accounts.userId, userId), eq(accounts.email, email)));
    await tx.delete(sessions).where(eq(sessions.userId, userId));
    await tx
      .delete(emailTokens)
      .where(and(eq(emailTokens.userId, userId), eq(emailTokens.purpose, "reset")));
  });
}

export async function verifyEmail(app: App, token: string) {
  const { userId, email } = await useToken(app, token, "verify");

  await app.db
    .update(accounts)
    .set({ emailVerifiedAt: new Date() })
    .where(and(eq(accounts.userId, userId), eq(accounts.email, email)));
}
