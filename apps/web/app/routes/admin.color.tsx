import { useState } from "react";
import { useRevalidator } from "react-router";

import { ColorPreview } from "~/components/admin/color-preview";
import { SaveForm } from "~/components/settings/save-form";
import { Field } from "~/components/ui/field";
import { STANDARD_COLOR } from "~/lib/accent";
import { api } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";
import { useInstance } from "~/lib/session";
import { toast, toastError } from "~/lib/toast";

import type { Route } from "./+types/admin.color";

export const meta: Route.MetaFunction = ({ matches }) =>
  pageMeta(rootOf(matches), { title: t("server.color"), noindex: true });

const save = (color: string) =>
  api.adminUpdateSettings({ body: { primaryColor: color === STANDARD_COLOR ? null : color } });

function ColorForm({ saved }: { saved: string }) {
  const [color, setColor] = useState(saved);

  return (
    <SaveForm save={(f) => save(f("primaryColor"))}>
      {(errors) => (
        <>
          <Field label={t("server.color")} error={errors.primaryColor} hint={t("server.colorHint")}>
            {(p) => (
              <input
                {...p}
                name="primaryColor"
                type="color"
                defaultValue={saved}
                onChange={(e) => setColor(e.target.value)}
              />
            )}
          </Field>
          <ColorPreview color={color} />
        </>
      )}
    </SaveForm>
  );
}

export default function ColorSettings() {
  const { primaryColor } = useInstance()!;
  const { revalidate } = useRevalidator();
  const reset = async () => {
    try {
      await save(STANDARD_COLOR);
      await revalidate();
      toast(t("settings.saved"));
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <section>
      {/* A new key shows what was saved, also after going back to the standard color. */}
      <ColorForm key={primaryColor} saved={primaryColor ?? STANDARD_COLOR} />
      {primaryColor && (
        <button type="button" className="text-btn color-reset" onClick={() => void reset()}>
          {t("server.colorStandard")}
        </button>
      )}
    </section>
  );
}
