import brand from "@app/brand";
import { Link, NavLink } from "react-router";

import { ServerMark } from "~/components/ui/mark";
import { t } from "~/lib/i18n";
import { useInstance, useMe } from "~/lib/session";

import { GuestSide } from "./guest-side";
import { MemberSide } from "./member-side";
import { Progress } from "./progress";
import { SearchBox } from "./search-box";
import { toFeed, toLibrary } from "./sign-in-links";

export function Header() {
  const me = useMe();
  const instance = useInstance();
  const name = instance?.name || brand.name;

  return (
    <header className="top on-dark">
      <div className="top-in">
        <Link to="/" className="logo" aria-label={t("nav.homeOf", { site: name })}>
          <ServerMark />
          {instance?.showName !== false && <span>{name}</span>}
        </Link>
        <nav className="top-nav" aria-label={t("nav.main")}>
          <NavLink to="/" end>
            {t("nav.home")}
          </NavLink>
          {/* Signed out they lead to the sign-in page, which is neither of them. */}
          {me ? (
            <NavLink to="/feed">{t("nav.feed")}</NavLink>
          ) : (
            <Link {...toFeed}>{t("nav.feed")}</Link>
          )}
          {me ? (
            <NavLink to="/library">{t("nav.library")}</NavLink>
          ) : (
            <Link {...toLibrary}>{t("nav.library")}</Link>
          )}
        </nav>
        <SearchBox />
        <div className="top-side">{me ? <MemberSide me={me} /> : <GuestSide />}</div>
      </div>
      <Progress />
    </header>
  );
}
