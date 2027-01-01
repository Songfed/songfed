import {
  ChartBar,
  GearSix,
  Heart,
  Playlist as PlaylistIcon,
  ShieldCheck,
  SignOut,
  SlidersHorizontal,
  User as UserIcon,
} from "@phosphor-icons/react";
import { useLocation } from "react-router";

import { Avatar } from "~/components/ui/avatar";
import { Menu } from "~/components/ui/menu";
import type { Me } from "~/lib/api/client";
import { cx } from "~/lib/cx";
import { t } from "~/lib/i18n";
import { isProfile } from "~/lib/is-profile";
import { useRoot } from "~/lib/session";
import { signOut } from "~/lib/sign-out";
import { toastError } from "~/lib/toast";

import { privacyItem } from "./privacy-item";
import { shortcutsItem } from "./shortcuts-item";
import { useThemeMenu } from "./use-theme-menu";

/** `menuOnly`: reachable only from this menu, so the profile picture is marked on them too. */
const pagesOf = (me: Me) => [
  { label: t("nav.profile"), icon: <UserIcon />, to: me.path, menuOnly: true },
  { label: t("nav.likes"), icon: <Heart />, to: "/library/likes" },
  { label: t("nav.playlists"), icon: <PlaylistIcon />, to: "/library/playlists" },
  { label: t("stats.title"), icon: <ChartBar />, to: "/stats", menuOnly: true },
  { label: t("nav.settings"), icon: <GearSix />, to: "/settings", menuOnly: true },
  ...(me.role === "user"
    ? []
    : [{ label: t("nav.moderation"), icon: <ShieldCheck />, to: "/moderation", menuOnly: true }]),
  ...(me.role === "admin"
    ? [
        {
          label: t("nav.serverSettings"),
          icon: <SlidersHorizontal />,
          to: "/admin",
          menuOnly: true,
        },
      ]
    : []),
];

export function AccountMenu({ me }: { me: Me }) {
  const root = useRoot();
  const theme = useThemeMenu();
  const { pathname } = useLocation();
  const pages = pagesOf(me).map((page) => ({
    ...page,
    current:
      page.to === me.path
        ? isProfile(me.path, pathname)
        : pathname === page.to || pathname.startsWith(`${page.to}/`),
  }));
  const onMenuOnlyPage = pages.some((page) => page.current && page.menuOnly);

  return (
    <Menu
      label={t("nav.account")}
      className={cx("me-btn", onMenuOnlyPage && "is-current")}
      trigger={<Avatar user={me} size={28} />}
      header={
        <div className="menu-head">
          <b>{me.displayName}</b>
          <span>
            @{me.handle}@{root?.instance.domain}
          </span>
        </div>
      }
      items={[
        ...pages,
        { ...theme.item, line: true },
        shortcutsItem(),
        privacyItem(root?.instance, pathname),
        {
          label: t("nav.signOut"),
          icon: <SignOut />,
          line: true,
          onSelect: () => void signOut().catch(toastError),
        },
      ]}
    />
  );
}
