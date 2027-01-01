import type { InstanceSettings } from "@app/contract";
import { isLanguage, SOURCE_LANGUAGE, t } from "@app/i18n/node";
import { and, eq, isNull } from "drizzle-orm";

import type { App } from "../app.ts";
import type { Tx } from "../db/index.ts";
import { instanceSettings, users } from "../db/schema/index.ts";
import { utcDay } from "../lib/days.ts";
import { invalidField } from "../lib/errors.ts";
import { replaceImage } from "./files.ts";

type Stored = Partial<Omit<typeof instanceSettings.$inferSelect, "id">>;

/** Almost every request asks for the settings. Other processes notice a change after this time. */
const CACHE_SECONDS = 5;

const storedSettings = async (app: App) => {
  const [row] = await app.cache.get("settings", CACHE_SECONDS, async () =>
    app.db.select().from(instanceSettings),
  );

  return row;
};

/** The first day with counts of its own. The migration made the row that holds it. */
export const dailyPlaysSince = async (app: App) =>
  (await storedSettings(app))?.dailyPlaysSince ?? utcDay(new Date());

/** The server's settings: what an admin chose in the app, or else the environment's values. */
export async function getSettings(app: App): Promise<InstanceSettings & { logo: string | null }> {
  const row = await storedSettings(app);
  const { config } = app;

  return {
    name: row?.name ?? config.INSTANCE_NAME,
    description: row?.description ?? config.INSTANCE_DESCRIPTION,
    contactEmail: (row?.contactEmail ?? config.CONTACT_EMAIL) || null,
    // A language can disappear in an update, and then its code means nothing.
    language: row?.language && isLanguage(row.language) ? row.language : SOURCE_LANGUAGE,
    primaryColor: row?.primaryColor ?? null,
    showName: row?.showName ?? true,
    registrationOpen: row?.registrationOpen ?? config.REGISTRATION_OPEN,
    logo: row?.logo ?? null,
  };
}

const store = (tx: Tx, values: Stored) =>
  tx
    .insert(instanceSettings)
    .values(values)
    .onConflictDoUpdate({ target: instanceSettings.id, set: values });

export async function updateSettings(app: App, changes: Partial<InstanceSettings>) {
  if (Object.keys(changes).length === 0) {
    return;
  }

  const { contactEmail, ...rest } = changes;

  if (rest.language && !isLanguage(rest.language)) {
    throw invalidField("language", t("errors.badLanguage"));
  }

  const stored: Stored = rest;

  // Empty means none. Without a value the environment's address would count again.
  if (contactEmail !== undefined) {
    stored.contactEmail = contactEmail ?? "";
  }

  await store(app.db, stored);
  app.cache.delete("settings");

  // Other servers see this name on requests that no person makes.
  if (changes.name) {
    await app.db
      .update(users)
      .set({ displayName: changes.name })
      .where(and(eq(users.kind, "instance"), isNull(users.domain)));
  }
}

export async function setLogo(app: App, file: string | null) {
  await replaceImage(app, "logo", file, async (tx, logo) => {
    const [before] = await tx.select().from(instanceSettings).for("update");

    await store(tx, { logo });

    return before?.logo;
  });
  app.cache.delete("settings");
}
