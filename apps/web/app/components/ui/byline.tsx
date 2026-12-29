import { GlobeSimple } from "@phosphor-icons/react";
import { Link } from "react-router";

import type { User } from "~/lib/api/client";
import { t } from "~/lib/i18n";

/** Name linked to the profile, with the home server when it is not this one. */
export function Byline({ user, server = true }: { user: User; server?: boolean }) {
  return (
    <span className="byline">
      <Link to={user.path} className="byline-name">
        {user.displayName}
      </Link>
      {server && user.domain && <Server domain={user.domain} />}
    </span>
  );
}

export const Server = ({ domain }: { domain: string }) => (
  <span className="server" title={t("server.hostedOn", { server: domain })}>
    <GlobeSimple aria-hidden="true" />
    <span className="sr">{t("server.hostedOn", { server: domain })}</span>
    <span className="server-name" aria-hidden="true">
      {domain}
    </span>
  </span>
);
