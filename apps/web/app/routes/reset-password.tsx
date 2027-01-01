import { useState } from "react";
import { Link, useSearchParams } from "react-router";

import { Button } from "~/components/ui/button";
import { Empty } from "~/components/ui/empty";
import { Field, FormError } from "~/components/ui/field";
import { api } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";
import { useForm } from "~/lib/use-form";

import type { Route } from "./+types/reset-password";

export const meta: Route.MetaFunction = ({ matches }) => [
  ...pageMeta(rootOf(matches), { title: t("auth.choose"), noindex: true }),
  { name: "referrer", content: "no-referrer" },
];

export default function ResetPassword() {
  const token = useSearchParams()[0].get("token");
  const [done, setDone] = useState(false);
  const f = useForm(async (v) => {
    await api.confirmPasswordReset({ body: { token: token!, password: v("password") } });
    setDone(true);
  });

  if (!token) {
    return (
      <Empty
        page
        title={t("auth.incomplete")}
        action={
          <Link className="btn btn-solid btn-md" to="/forgot-password">
            {t("auth.newLink")}
          </Link>
        }
      >
        {t("auth.incompleteText")}
      </Empty>
    );
  }

  if (done) {
    return (
      <Empty
        page
        title={t("auth.changed")}
        action={
          <Link className="btn btn-solid btn-md" to="/login">
            {t("auth.signIn")}
          </Link>
        }
      >
        {t("auth.changedText")}
      </Empty>
    );
  }

  return (
    <form className="stack" method="post" onSubmit={f.onSubmit}>
      <h1>{t("auth.choose")}</h1>
      <Field label={t("auth.newPassword")} hint={t("auth.passwordHint")} error={f.fields.password}>
        {(p) => (
          <input
            {...p}
            name="password"
            type="password"
            required
            minLength={10}
            maxLength={200}
            autoComplete="new-password"
            autoFocus
          />
        )}
      </Field>
      <FormError>{f.error ?? f.fields.token}</FormError>
      <Button type="submit" variant="solid" size="lg" busy={f.busy}>
        {t("auth.savePassword")}
      </Button>
      {f.error && (
        <p>
          <Link to="/forgot-password">{t("auth.newLink")}</Link>
        </p>
      )}
    </form>
  );
}
