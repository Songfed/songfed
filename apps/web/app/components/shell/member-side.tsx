import { Bell, UploadSimple } from "@phosphor-icons/react";
import { NavLink } from "react-router";

import type { Me } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { useUnread } from "~/lib/use-unread";

import { AccountMenu } from "./account-menu";

/** The right side of the header for people who are signed in. */
export function MemberSide({ me }: { me: Me }) {
  const unread = useUnread();

  return (
    <>
      <NavLink to="/upload" className="top-link" aria-label={t("nav.upload")}>
        <UploadSimple weight="bold" />
        <span>{t("nav.upload")}</span>
      </NavLink>
      <NavLink
        to="/notifications"
        className="icon-btn bell"
        aria-label={unread ? t("nav.unread", { count: unread }) : t("nav.notifications")}
      >
        <Bell weight="fill" />
        {unread > 0 && (
          <span className="dot" aria-hidden="true">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </NavLink>
      <AccountMenu me={me} />
    </>
  );
}
