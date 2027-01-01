import { SaveForm } from "~/components/settings/save-form";
import { api } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";
import { useInstance } from "~/lib/session";

import type { Route } from "./+types/admin.sign-ups";

export const meta: Route.MetaFunction = ({ matches }) =>
  pageMeta(rootOf(matches), { title: t("server.pages.signUps"), noindex: true });

export default function SignUpSettings() {
  const { registrationOpen } = useInstance()!;

  return (
    <section>
      <SaveForm
        save={(f) => api.adminUpdateSettings({ body: { registrationOpen: f("open") === "on" } })}
      >
        {() => (
          <label className="check">
            <input type="checkbox" name="open" defaultChecked={registrationOpen} />{" "}
            <span>
              {t("server.open")}
              <small>{t("server.openHint")}</small>
            </span>
          </label>
        )}
      </SaveForm>
    </section>
  );
}
