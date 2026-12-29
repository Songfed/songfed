import type { ProfileLink } from "@app/contract";
import { isLanguage, t } from "@app/i18n/node";
import { and, count, eq, isNull } from "drizzle-orm";

import type { App } from "../../app.ts";
import { accounts, follows, notifications, users } from "../../db/schema/index.ts";
import * as deliver from "../../federation/deliver/index.ts";
import { AppError, invalidField, notFound } from "../../lib/errors.ts";
import { textToHtml } from "../../lib/text.ts";
import { activeUser, notBlocked, toProfiles, type ViewerId } from "../../present/index.ts";
import { replaceImage } from "../files.ts";
import { findUser } from "./find.ts";

export async function getProfile(app: App, ref: string, viewer: ViewerId) {
  const [profile] = await toProfiles(app, [await findUser(app, ref)], viewer);
  if (!profile) throw notFound("user");
  return profile;
}

/** Every page asks for this, so it stops counting where the number no longer matters. */
const MAX_UNREAD = 100;

export async function getMe(app: App, userId: string) {
  const [row] = await app.db
    .select()
    .from(users)
    .innerJoin(accounts, eq(accounts.userId, users.id))
    .where(and(eq(users.id, userId), activeUser));
  if (!row) throw new AppError("unauthorized", t("errors.signIn"));
  const [profile] = await toProfiles(app, [row.users], userId);
  const unread = await app.db
    .select({ id: notifications.id })
    .from(notifications)
    .innerJoin(users, eq(users.id, notifications.actorId))
    .where(
      and(
        eq(notifications.userId, userId),
        isNull(notifications.readAt),
        activeUser,
        notBlocked(userId),
      ),
    )
    .limit(MAX_UNREAD);
  const [pending] = await app.db
    .select({ n: count() })
    .from(follows)
    .innerJoin(users, eq(users.id, follows.followerId))
    .where(and(eq(follows.followeeId, userId), eq(follows.accepted, false), activeUser));
  if (!profile) throw notFound("user");
  return {
    ...profile,
    email: row.accounts.email,
    emailVerified: row.accounts.emailVerifiedAt !== null,
    role: row.accounts.role,
    defaultLicense: row.accounts.defaultLicense,
    language: row.accounts.language,
    unreadNotifications: unread.length,
    pendingFollowRequests: pending?.n ?? 0,
  };
}

export type ProfileUpdate = {
  displayName?: string;
  bio?: string;
  location?: string | null;
  links?: ProfileLink[];
  requiresFollowApproval?: boolean;
  defaultLicense?: typeof accounts.$inferInsert.defaultLicense;
  language?: string | null;
};

export async function updateMe(app: App, userId: string, update: ProfileUpdate) {
  const { defaultLicense, language, ...profile } = update;
  if (language && !isLanguage(language)) throw invalidField("language", t("errors.badValue"));
  if (Object.keys(profile).length > 0) {
    await app.db
      .update(users)
      .set({
        ...profile,
        ...(profile.location !== undefined ? { location: profile.location || null } : {}),
        ...(profile.bio !== undefined ? { bioHtml: textToHtml(profile.bio) } : {}),
      })
      .where(eq(users.id, userId));
    await deliver.updateActor(app, userId);
  }
  if (defaultLicense || language !== undefined) {
    await app.db
      .update(accounts)
      .set({ defaultLicense, language })
      .where(eq(accounts.userId, userId));
  }
  return getMe(app, userId);
}

export async function setProfileImage(
  app: App,
  userId: string,
  kind: "avatar" | "banner",
  file: string | null,
) {
  await replaceImage(app, kind, file, async (tx, key) => {
    const [before] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
    await tx
      .update(users)
      .set({ [kind]: key })
      .where(eq(users.id, userId));
    return before?.[kind];
  });
  await deliver.updateActor(app, userId);
  return getMe(app, userId);
}
