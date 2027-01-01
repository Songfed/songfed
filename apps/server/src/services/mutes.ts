import { t } from "@app/i18n/node";
import { and, eq } from "drizzle-orm";

import type { App } from "../app.ts";
import { mutes } from "../db/schema/index.ts";
import { AppError } from "../lib/errors.ts";
import { findUser } from "./users/find.ts";
import { getProfile } from "./users/profile.ts";

/** Keeps someone out of what this person sees by itself. Follows stay, and nobody is told. */
export async function mute(app: App, userId: string, ref: string) {
  const target = await findUser(app, ref);

  if (target.id === userId) {
    throw new AppError("validation_failed", t("errors.muteSelf"));
  }

  await app.db.insert(mutes).values({ muterId: userId, mutedId: target.id }).onConflictDoNothing();

  return getProfile(app, target.id, userId);
}

export async function unmute(app: App, userId: string, ref: string) {
  const target = await findUser(app, ref);

  await app.db.delete(mutes).where(and(eq(mutes.muterId, userId), eq(mutes.mutedId, target.id)));

  return getProfile(app, target.id, userId);
}
