import { data, Outlet } from "react-router";

import { SettingsTabs } from "~/components/settings/tabs";
import { load } from "~/lib/api/server";
import { t } from "~/lib/i18n";

import type { Route } from "./+types/admin";

const pages = () => ({
  "/admin": t("server.pages.general"),
  "/admin/logo": t("server.pages.logo"),
  "/admin/color": t("server.pages.color"),
  "/admin/sign-ups": t("server.pages.signUps"),
  "/admin/privacy": t("policy.privacy"),
  "/admin/terms": t("policy.terms"),
  "/admin/team": t("server.pages.team"),
});

export const loader = ({ request }: Route.LoaderArgs) =>
  load(request, async (a) => {
    if ((await a.getMe()).role !== "admin") {
      throw data({ message: t("server.adminsOnly") }, { status: 403 });
    }

    return null;
  });

/** Settings of the whole server, for its admins. */
export default function ServerSettings() {
  return (
    <div className="wrap narrow settings">
      <h1 className="page-title">{t("nav.serverSettings")}</h1>
      <SettingsTabs label={t("server.pages.label")} pages={pages()} />
      <Outlet />
    </div>
  );
}
