import type { InstanceSettings } from "@app/contract";
import { isLanguage, SOURCE_LANGUAGE, t } from "@app/i18n/node";
import { and, eq, isNull } from "drizzle-orm";

import type { App } from "../app.ts";
import { instanceSettings, users } from "../db/schema/index.ts";
import { invalidField } from "../lib/errors.ts";
import { replaceImage } from "./files.ts";

type Stored = Partial<Omit<typeof instanceSettings.$inferSelect, "id">>;

/** The server's settings: what an admin chose in the app, or else the environment's values. */
export async function getSettings(app: App): Promise<InstanceSettings & { logo: string | null }> {
  const [row] = await app.db.select().from(instanceSettings);
  const { config } = app;
  return {
    name: row?.name ?? config.INSTANCE_NAME,
    description: row?.description ?? config.INSTANCE_DESCRIPTION,
    contactEmail: (row?.contactEmail ?? config.CONTACT_EMAIL) || null,
    // A language can disappear in an update, and then its code means nothing.
    language: row?.language && isLanguage(row.language) ? row.language : SOURCE_LANGUAGE,
    registrationOpen: row?.registrationOpen ?? config.REGISTRATION_OPEN,
    logo: row?.logo ?? null,
  };
}

const store = (app: App, values: Stored) =>
  app.db
    .insert(instanceSettings)
    .values(values)
    .onConflictDoUpdate({ target: instanceSettings.id, set: values });

export async function updateSettings(app: App, changes: Partial<InstanceSettings>) {
  if (Object.keys(changes).length === 0) return;
  const { contactEmail, ...rest } = changes;
  if (rest.language && !isLanguage(rest.language))
    throw invalidField("language", t("errors.badLanguage"));
  await store(app, {
    ...rest,
    ...(contactEmail === undefined ? {} : { contactEmail: contactEmail ?? "" }),
  });
  // Other servers see this name on requests that no person makes.
  if (changes.name)
    await app.db
      .update(users)
      .set({ displayName: changes.name })
      .where(and(eq(users.kind, "instance"), isNull(users.domain)));
}

export async function setLogo(app: App, file: string | null) {
  const { logo } = await getSettings(app);
  await store(app, { logo: await replaceImage(app, "logo", logo, file) });
}
