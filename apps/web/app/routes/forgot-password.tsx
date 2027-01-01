import { useState } from "react";
import { Link } from "react-router";

import { Button } from "~/components/ui/button";
import { Empty } from "~/components/ui/empty";
import { Field, FormError } from "~/components/ui/field";
import { Rich } from "~/components/ui/rich";
import { api } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";
import { useInstance } from "~/lib/session";
import { useForm } from "~/lib/use-form";

import type { Route } from "./+types/forgot-password";

export const meta: Route.MetaFunction = ({ matches }) =>
  pageMeta(rootOf(matches), { title: t("auth.resetTitle"), noindex: true });

export default function ForgotPassword() {
  const instance = useInstance()!;
  const [sent, setSent] = useState<string>();
  const f = useForm(async (v) => {
    await api.requestPasswordReset({ body: { email: v("email") } });
    setSent(v("email"));
  });

  if (!instance.emailEnabled) {
    return (
      <Empty page title={t("auth.askAdmin")}>
        {t("auth.noEmail", { site: instance.name })}
        {instance.contactEmail && (
          <>
            {" "}
            <Rich
              text="auth.writeTo"
              values={{ email: instance.contactEmail }}
              tags={{
                link: (address) => <a href={`mailto:${instance.contactEmail}`}>{address}</a>,
              }}
            />
          </>
        )}
      </Empty>
    );
  }

  if (sent) {
    return (
      <Empty
        page
        title={t("auth.checkInbox")}
        action={
          <Link className="btn btn-plain btn-md" to="/login">
            {t("auth.back")}
          </Link>
        }
      >
        {t("auth.sentText", { email: sent })}
      </Empty>
    );
  }

  return (
    <form className="stack" method="post" onSubmit={f.onSubmit}>
      <h1>{t("auth.reset")}</h1>
      <Field label={t("auth.email")} error={f.fields.email} hint={t("auth.resetHint")}>
        {(p) => <input {...p} name="email" type="email" required autoComplete="email" autoFocus />}
      </Field>
      <FormError>{f.error}</FormError>
      <Button type="submit" variant="solid" size="lg" busy={f.busy}>
        {t("auth.sendReset")}
      </Button>
      <p>
        <Link to="/login">{t("auth.back")}</Link>
      </p>
    </form>
  );
}
