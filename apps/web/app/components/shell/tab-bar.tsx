import { Books, House, MagnifyingGlass, Waves } from "@phosphor-icons/react";
import { Link, NavLink } from "react-router";

import { t } from "~/lib/i18n";
import { useMe } from "~/lib/session";

import { toFeed, toLibrary } from "./sign-in-links";

export function TabBar() {
  const me = useMe();

  return (
    <nav className="tabs-bar" aria-label={t("nav.sections")}>
      <NavLink to="/" end>
        <House weight="fill" />
        <span>{t("nav.home")}</span>
      </NavLink>
      {me ? (
        <NavLink to="/feed">
          <Waves weight="bold" />
          <span>{t("nav.feed")}</span>
        </NavLink>
      ) : (
        <Link {...toFeed}>
          <Waves weight="bold" />
          <span>{t("nav.feed")}</span>
        </Link>
      )}
      <NavLink to="/search">
        <MagnifyingGlass weight="bold" />
        <span>{t("nav.search")}</span>
      </NavLink>
      {me ? (
        <NavLink to="/library">
          <Books weight="fill" />
          <span>{t("nav.library")}</span>
        </NavLink>
      ) : (
        <Link {...toLibrary}>
          <Books weight="fill" />
          <span>{t("nav.library")}</span>
        </Link>
      )}
    </nav>
  );
}
