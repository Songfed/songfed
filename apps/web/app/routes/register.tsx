import { useState } from "react";
import { Link, useRevalidator } from "react-router";

import { Agreement } from "~/components/auth/agreement";
import { Button } from "~/components/ui/button";
import { Empty } from "~/components/ui/empty";
import { Field, FormError } from "~/components/ui/field";
import { Rich } from "~/components/ui/rich";
import { api, ApiError } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";
import { useLeaveWhenSignedIn } from "~/lib/next";
import { useInstance } from "~/lib/session";
import { useForm } from "~/lib/use-form";

import type { Route } from "./+types/register";

export const meta: Route.MetaFunction = ({ matches }) =>
  pageMeta(rootOf(matches), { title: t("auth.createAccount"), path: "/register" });

export default function Register() {
  const instance = useInstance()!;

  return instance.registrationOpen ? <RegisterForm /> : <RegistrationClosed />;
}

function RegistrationClosed() {
  const instance = useInstance()!;

  return (
    <Empty
      page
      title={t("auth.closed")}
      action={
        <Link className="btn btn-plain btn-md" to="/">
          {t("auth.listenWithout")}
        </Link>
      }
    >
      {t("auth.closedText", { site: instance.name })}
    </Empty>
  );
}

function RegisterForm() {
  const instance = useInstance()!;
  const { query, intent, state } = useLeaveWhenSignedIn();
  const { revalidate } = useRevalidator();
  const [name, setName] = useState("");
  const f = useForm(async (v) => {
    try {
      await api.register({
        body: {
          username: v("username"),
          email: v("email"),
          password: v("password"),
          ...(v("displayName").trim() ? { displayName: v("displayName") } : {}),
          ...(v("acceptTerms") ? { acceptTerms: true } : {}),
        },
      });
    } catch (err) {
      // An admin published terms while this page was open, so show them.
      if (err instanceof ApiError && err.fields.acceptTerms) {
        await revalidate();
      }

      throw err;
    }

    await revalidate();
  });

  return (
    <form className="stack" method="post" onSubmit={f.onSubmit}>
      <h1>{t("auth.createOn", { site: instance.name })}</h1>
      {intent && (
        <p className="intent">
          {t(`why.register.${intent.to}`, { name: intent.name ?? "" })}{" "}
          {intent.act && t("auth.continues")}
        </p>
      )}
      <Field
        label={t("auth.username")}
        error={f.fields.username}
        hint={
          <Rich
            text="auth.usernameHint"
            values={{
              handle: `@${name.trim().toLowerCase() || t("auth.namePlaceholder")}@${instance.domain}`,
            }}
            tags={{ handle: (handle) => <b>{handle}</b> }}
          />
        }
      >
        {(p) => (
          <input
            {...p}
            name="username"
            type="text"
            required
            minLength={2}
            maxLength={30}
            pattern="[A-Za-z0-9_]+"
            title={t("auth.usernameTitle")}
            autoComplete="username"
            autoCapitalize="none"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        )}
      </Field>
      <Field label={t("auth.displayName")} error={f.fields.displayName}>
        {(p) => (
          <input {...p} name="displayName" type="text" maxLength={50} autoComplete="nickname" />
        )}
      </Field>
      <Field label={t("auth.email")} error={f.fields.email} hint={t("auth.emailHint")}>
        {(p) => <input {...p} name="email" type="email" required autoComplete="email" />}
      </Field>
      <Field label={t("auth.password")} error={f.fields.password} hint={t("auth.passwordHint")}>
        {(p) => (
          <input
            {...p}
            name="password"
            type="password"
            required
            minLength={10}
            maxLength={200}
            autoComplete="new-password"
          />
        )}
      </Field>
      <Agreement error={f.fields.acceptTerms} />
      <FormError>{f.error}</FormError>
      <Button type="submit" variant="solid" size="lg" busy={f.busy}>
        {t("auth.createAccount")}
      </Button>
      <p>
        <Rich
          text="auth.haveAccount"
          tags={{
            link: (label) => (
              <Link to={`/login${query}`} state={state}>
                {label}
              </Link>
            ),
          }}
        />
      </p>
    </form>
  );
}
