import { and, eq, gt } from "drizzle-orm";

import type { App } from "../../app.ts";
import { accounts, sessions, users } from "../../db/schema/index.ts";
import { randomToken, sha256 } from "../../lib/crypto.ts";
import { activeUser } from "../../present/index.ts";

export const SESSION_SECONDS = 60 * 60 * 24 * 60;

export async function createSession(app: App, userId: string) {
  const token = randomToken();

  await app.db.insert(sessions).values({
    tokenHash: sha256(token),
    userId,
    expiresAt: new Date(Date.now() + SESSION_SECONDS * 1000),
  });

  return token;
}

export type Viewer = {
  id: string;
  role: "user" | "moderator" | "admin";
  isModerator: boolean;
  emailVerified: boolean;
};

/** Who a session token belongs to. `renewed` asks the caller to refresh the cookie. */
export async function readSession(
  app: App,
  token: string,
): Promise<{ viewer: Viewer; renewed: boolean } | null> {
  const tokenHash = sha256(token);
  const [row] = await app.db
    .select({
      id: users.id,
      role: accounts.role,
      verifiedAt: accounts.emailVerifiedAt,
      expiresAt: sessions.expiresAt,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .innerJoin(accounts, eq(accounts.userId, users.id))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, new Date()), activeUser));

  if (!row) {
    return null;
  }

  const renewed = row.expiresAt.getTime() - Date.now() < (SESSION_SECONDS * 1000) / 2;

  if (renewed) {
    await app.db
      .update(sessions)
      .set({ expiresAt: new Date(Date.now() + SESSION_SECONDS * 1000) })
      .where(eq(sessions.tokenHash, tokenHash));
  }

  const viewer = {
    id: row.id,
    role: row.role,
    isModerator: row.role !== "user",
    emailVerified: row.verifiedAt !== null,
  };

  return { viewer, renewed };
}

export async function logout(app: App, token: string) {
  await app.db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
}
