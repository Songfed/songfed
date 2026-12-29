import { NavLink, Outlet } from "react-router";

import { load } from "~/lib/api/server";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";

import type { Route } from "./+types/library";

export const loader = ({ request }: Route.LoaderArgs) => load(request, (a) => a.getMe());
export const meta: Route.MetaFunction = ({ matches }) =>
  pageMeta(rootOf(matches), { title: t("library.title"), noindex: true });

export default function Library({ loaderData: me }: Route.ComponentProps) {
  return (
    <div className="wrap">
      <h1 className="page-title">{t("library.title")}</h1>
      <nav className="tabs" aria-label={t("library.sections")}>
        <NavLink to="/library" end>
          {t("library.history")}
        </NavLink>
        <NavLink to="/library/likes">{t("library.likes")}</NavLink>
        <NavLink to="/library/playlists">{t("library.playlists")}</NavLink>
        <NavLink to="/library/following">{t("library.following")}</NavLink>
      </nav>
      <Outlet context={me} />
    </div>
  );
}
