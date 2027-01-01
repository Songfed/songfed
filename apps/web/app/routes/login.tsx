import { Link, useRevalidator } from "react-router";

import { RemoteAccount } from "~/components/auth/remote-account";
import { Button } from "~/components/ui/button";
import { Field, FormError } from "~/components/ui/field";
import { Rich } from "~/components/ui/rich";
import { api } from "~/lib/api/client";
import { setLanguage, t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";
import { useLeaveWhenSignedIn } from "~/lib/next";
import { useInstance } from "~/lib/session";
import { useForm } from "~/lib/use-form";

import type { Route } from "./+types/login";

export const meta: Route.MetaFunction = ({ matches }) =>
  pageMeta(rootOf(matches), { title: t("auth.signIn"), noindex: true });

export default function Login() {
  const instance = useInstance()!;
  const { query, intent, state } = useLeaveWhenSignedIn();
  const { revalidate } = useRevalidator();
  const f = useForm(async (v) => {
    const me = await api.login({ body: { login: v("login"), password: v("password") } });

    // Chosen on another device, so it holds here too.
    if (me.language) {
      await setLanguage(me.language, instance.language);
    }

    await revalidate();
  });

  return (
    <>
      <form className="stack" method="post" onSubmit={f.onSubmit}>
        <h1>{t("auth.signInTo", { site: instance.name })}</h1>
        {intent && (
          <p className="intent">
            {t(`why.signIn.${intent.to}`, { name: intent.name ?? "" })}{" "}
            {intent.act && t("auth.continues")}
          </p>
        )}
        <Field label={t("auth.login")} error={f.fields.login}>
          {(p) => (
            <input
              {...p}
              name="login"
              type="text"
              required
              autoComplete="username"
              autoCapitalize="none"
              autoFocus
            />
          )}
        </Field>
        <Field label={t("auth.password")} error={f.fields.password}>
          {(p) => (
            <input
              {...p}
              name="password"
              type="password"
              required
              autoComplete="current-password"
            />
          )}
        </Field>
        <FormError>{f.error}</FormError>
        <Button type="submit" variant="solid" size="lg" busy={f.busy}>
          {t("auth.signIn")}
        </Button>
        <p>
          <Link to="/forgot-password">{t("auth.forgot")}</Link>
        </p>
        {instance.registrationOpen ? (
          <p>
            <Rich
              text="auth.newHere"
              tags={{
                link: (label) => (
                  <Link to={`/register${query}`} state={state}>
                    {label}
                  </Link>
                ),
              }}
            />
          </p>
        ) : (
          <p className="note">{t("auth.closedNote", { site: instance.name })}</p>
        )}
      </form>
      {intent?.address && <RemoteAccount address={intent.address} />}
    </>
  );
}
