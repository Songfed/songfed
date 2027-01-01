import { useOutletContext } from "react-router";

import { SaveForm } from "~/components/settings/save-form";
import { Field } from "~/components/ui/field";
import { api, type License, type Me } from "~/lib/api/client";
import { licenseOptions } from "~/lib/format";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";

import type { Route } from "./+types/settings.uploads";

export const meta: Route.MetaFunction = ({ matches }) =>
  pageMeta(rootOf(matches), { title: t("settings.uploads.title"), noindex: true });

export default function UploadSettings() {
  const me = useOutletContext<Me>();

  return (
    <section>
      <SaveForm
        save={(f) => api.updateMe({ body: { defaultLicense: f("defaultLicense") as License } })}
      >
        {(errors) => (
          <Field
            label={t("settings.uploads.license")}
            error={errors.defaultLicense}
            hint={t("settings.uploads.licenseHint")}
          >
            {(p) => (
              <select {...p} name="defaultLicense" defaultValue={me.defaultLicense}>
                {licenseOptions().map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            )}
          </Field>
        )}
      </SaveForm>
    </section>
  );
}
