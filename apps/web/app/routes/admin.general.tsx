import { SaveForm } from "~/components/settings/save-form";
import { Field } from "~/components/ui/field";
import { api } from "~/lib/api/client";
import { languages, t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";
import { useInstance } from "~/lib/session";

import type { Route } from "./+types/admin.general";

export const meta: Route.MetaFunction = ({ matches }) =>
  pageMeta(rootOf(matches), { title: t("nav.serverSettings"), noindex: true });

export default function GeneralSettings() {
  const instance = useInstance()!;

  return (
    <section>
      <SaveForm
        save={(f) =>
          api.adminUpdateSettings({
            body: {
              name: f("name"),
              description: f("description"),
              contactEmail: f("contactEmail").trim() || null,
              language: f("language"),
            },
          })
        }
      >
        {(errors) => (
          <>
            <Field
              label={t("server.nameLabel")}
              error={errors.name}
              hint={t("server.nameHint", { domain: instance.domain })}
            >
              {(p) => (
                <input
                  {...p}
                  name="name"
                  type="text"
                  required
                  maxLength={40}
                  defaultValue={instance.name}
                  autoComplete="off"
                />
              )}
            </Field>
            <Field
              label={t("server.description")}
              error={errors.description}
              hint={t("server.descriptionHint")}
            >
              {(p) => (
                <textarea
                  {...p}
                  name="description"
                  rows={4}
                  maxLength={500}
                  defaultValue={instance.description}
                />
              )}
            </Field>
            <Field
              label={t("server.contact")}
              error={errors.contactEmail}
              hint={t("server.contactHint")}
            >
              {(p) => (
                <input
                  {...p}
                  name="contactEmail"
                  type="email"
                  maxLength={254}
                  defaultValue={instance.contactEmail ?? ""}
                  autoComplete="off"
                />
              )}
            </Field>
            <Field
              label={t("server.language")}
              error={errors.language}
              hint={t("server.languageHint")}
            >
              {(p) => (
                <select {...p} name="language" defaultValue={instance.language}>
                  {languages.map((l) => (
                    <option key={l.code} value={l.code} lang={l.code}>
                      {l.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </>
        )}
      </SaveForm>
    </section>
  );
}
