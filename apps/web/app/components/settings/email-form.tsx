import { useRevalidator } from "react-router";

import { Button } from "~/components/ui/button";
import { Field, FormError } from "~/components/ui/field";
import { api, type Me } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { useInstance } from "~/lib/session";
import { toast, toastError } from "~/lib/toast";
import { useForm } from "~/lib/use-form";

import { CurrentPassword } from "./password-field";

export function EmailForm({ me }: { me: Me }) {
  const { emailEnabled } = useInstance()!;
  const { revalidate } = useRevalidator();
  const { fields, error, busy, onSubmit } = useForm(async (f, form) => {
    await api.changeEmail({ body: { email: f("email"), password: f("password") } });
    form.reset();
    await revalidate();
    toast(emailEnabled ? t("settings.email.check") : t("settings.email.changed"));
  });

  return (
    <>
      <p className="account-email">
        <b>{me.email}</b> <Confirmation me={me} emailEnabled={emailEnabled} />
      </p>
      <form className="stack" onSubmit={onSubmit}>
        <Field label={t("settings.email.new")} error={fields.email}>
          {(p) => <input {...p} name="email" type="email" required autoComplete="email" />}
        </Field>
        <CurrentPassword name="password" error={fields.password} />
        <FormError>{error}</FormError>
        <div className="form-actions">
          <Button type="submit" busy={busy}>
            {t("settings.email.change")}
          </Button>
        </div>
      </form>
    </>
  );
}

function Confirmation({ me, emailEnabled }: { me: Me; emailEnabled: boolean }) {
  if (me.emailVerified) {
    return <span className="note">{t("settings.email.confirmed")}</span>;
  }

  if (!emailEnabled) {
    return null;
  }

  const resend = () =>
    api
      .resendVerification()
      .then(() => toast(t("settings.email.sent")))
      .catch(toastError);

  return (
    <>
      <span className="note">{t("settings.email.notConfirmed")}</span>{" "}
      <button type="button" className="text-btn" onClick={resend}>
        {t("settings.email.resend")}
      </button>
    </>
  );
}
