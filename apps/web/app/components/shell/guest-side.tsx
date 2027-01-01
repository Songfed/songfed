import { Link, useLocation } from "react-router";

import { Menu } from "~/components/ui/menu";
import { t } from "~/lib/i18n";
import { useRoot } from "~/lib/session";

import { privacyItem } from "./privacy-item";
import { shortcutsItem } from "./shortcuts-item";
import { useThemeMenu } from "./use-theme-menu";

/** The right side of the header for visitors who are not signed in. */
export function GuestSide() {
  const root = useRoot();
  const theme = useThemeMenu();
  const { pathname, search } = useLocation();
  const signingIn = pathname === "/login" || pathname === "/register";
  const next = signingIn ? "" : `?next=${encodeURIComponent(pathname + search)}`;

  return (
    <>
      <Link to={`/login${next}`} className="btn btn-bar btn-sm">
        {t("auth.signIn")}
      </Link>
      {root?.instance.registrationOpen && (
        <Link to={`/register${next}`} className="btn btn-light btn-sm only-wide">
          {t("auth.createAccount")}
        </Link>
      )}
      <Menu
        label={t("nav.theme")}
        className="icon-btn"
        trigger={theme.icon}
        items={[theme.item, shortcutsItem(), privacyItem(root?.instance, pathname)]}
      />
    </>
  );
}
