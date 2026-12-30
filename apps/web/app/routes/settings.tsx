import { Outlet } from "react-router";

import { SettingsTabs } from "~/components/settings/tabs";
import { load } from "~/lib/api/server";
import { languages, t } from "~/lib/i18n";

import type { Route } from "./+types/settings";

const pages = () => ({
  "/settings": t("settings.pages.profile"),
  // Nothing to choose while there is only one language.
  ...(languages.length > 1 ? { "/settings/language": t("language.label") } : {}),
  "/settings/privacy": t("settings.pages.privacy"),
  "/settings/uploads": t("settings.pages.uploads"),
  "/settings/lists": t("settings.pages.lists"),
  "/settings/sign-in": t("settings.pages.signIn"),
  "/settings/delete": t("settings.pages.delete"),
});

export const loader = ({ request }: Route.LoaderArgs) => load(request, (a) => a.getMe());

/** The account's own settings, one small page each. */
export default function Settings({ loaderData: me }: Route.ComponentProps) {
  return (
    <div className="wrap narrow settings">
      <h1 className="page-title">{t("nav.settings")}</h1>
      <SettingsTabs label={t("settings.pages.label")} pages={pages()} />
      <Outlet context={me} />
    </div>
  );
}
