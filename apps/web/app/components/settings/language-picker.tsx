import { useRevalidator } from "react-router";

import { Field } from "~/components/ui/field";
import { api } from "~/lib/api/client";
import { languages, setLanguage, t } from "~/lib/i18n";
import { useInstance, useMe } from "~/lib/session";
import { toast, toastError } from "~/lib/toast";

/** The language of the app and of emails, for one person. Nothing to pick while there is only one. */
export function LanguagePicker() {
  const me = useMe();
  const { language: mainLanguage } = useInstance()!;
  const { revalidate } = useRevalidator();

  if (!me || languages.length < 2) {
    return null;
  }

  const choose = async (choice: string | null) => {
    try {
      await api.updateMe({ body: { language: choice } });
      await setLanguage(choice, mainLanguage);
      await revalidate();
      toast(t("language.saved"));
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <Field label={t("language.label")} hint={t("language.hint")}>
      {(field) => (
        <select
          {...field}
          value={me.language ?? ""}
          onChange={(e) => void choose(e.target.value || null)}
        >
          <option value="">{t("language.automatic")}</option>
          {languages.map(({ code, name }) => (
            <option key={code} value={code} lang={code}>
              {name}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}
