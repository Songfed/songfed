import { useOutletContext } from "react-router";

import { EmailForm } from "~/components/settings/email-form";
import { PasswordForm } from "~/components/settings/password-form";
import { Button } from "~/components/ui/button";
import type { Me } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";
import { signOut } from "~/lib/sign-out";
import { toastError } from "~/lib/toast";

import type { Route } from "./+types/settings.sign-in";

export const meta: Route.MetaFunction = ({ matches }) =>
  pageMeta(rootOf(matches), { title: t("settings.pages.signIn"), noindex: true });

export default function SignInSettings() {
  const me = useOutletContext<Me>();

  return (
    <>
      <section>
        <h2>{t("settings.email.title")}</h2>
        <EmailForm me={me} />
      </section>
      <section>
        <h2>{t("settings.password.title")}</h2>
        <PasswordForm />
      </section>
      <section>
        <h2>{t("settings.device")}</h2>
        <Button onClick={() => void signOut().catch(toastError)}>{t("nav.signOut")}</Button>
      </section>
    </>
  );
}
