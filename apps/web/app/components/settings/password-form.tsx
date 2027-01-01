import { Button } from "~/components/ui/button";
import { Field, FormError } from "~/components/ui/field";
import { api } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { toast } from "~/lib/toast";
import { useForm } from "~/lib/use-form";

import { CurrentPassword } from "./password-field";

export function PasswordForm() {
  const { fields, error, busy, onSubmit } = useForm(async (f, form) => {
    await api.changePassword({
      body: { currentPassword: f("currentPassword"), newPassword: f("newPassword") },
    });
    form.reset();
    toast(t("settings.password.changed"));
  });

  return (
    <form className="stack" onSubmit={onSubmit}>
      <CurrentPassword name="currentPassword" error={fields.currentPassword} />
      <Field
        label={t("settings.password.new")}
        hint={t("settings.password.hint")}
        error={fields.newPassword}
      >
        {(p) => (
          <input
            {...p}
            name="newPassword"
            type="password"
            required
            minLength={10}
            maxLength={200}
            autoComplete="new-password"
          />
        )}
      </Field>
      <FormError>{error}</FormError>
      <div className="form-actions">
        <Button type="submit" busy={busy}>
          {t("settings.password.change")}
        </Button>
      </div>
    </form>
  );
}
