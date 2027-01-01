import { Link, useOutletContext } from "react-router";

import { CurrentPassword } from "~/components/settings/password-field";
import { Button } from "~/components/ui/button";
import { FormError } from "~/components/ui/field";
import { Rich } from "~/components/ui/rich";
import { api, type Me } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";
import { player } from "~/lib/player/store";
import { useForm } from "~/lib/use-form";

import type { Route } from "./+types/settings.delete";

export const meta: Route.MetaFunction = ({ matches }) =>
  pageMeta(rootOf(matches), { title: t("settings.pages.delete"), noindex: true });

/** The password is the confirmation: nothing is deleted by one wrong click. */
export default function DeleteAccount() {
  const me = useOutletContext<Me>();
  const { fields, error, busy, onSubmit } = useForm(async (f) => {
    await api.deleteMe({ body: { password: f("password") } });
    player.reset();
    location.assign("/");
  });

  return (
    <section>
      <h2>{t("settings.delete.title")}</h2>
      <form className="stack" onSubmit={onSubmit}>
        <p>{t("settings.delete.text", { username: me.username })}</p>
        <p className="prose-links">
          <Rich
            text="settings.delete.keep"
            tags={{ tracks: (label) => <Link to={`${me.path}/tracks`}>{label}</Link> }}
          />
        </p>
        <CurrentPassword
          name="password"
          label={t("settings.delete.password")}
          error={fields.password}
        />
        <FormError>{error}</FormError>
        <div className="form-actions">
          <Button type="submit" variant="danger" busy={busy}>
            {t("settings.pages.delete")}
          </Button>
        </div>
      </form>
    </section>
  );
}
