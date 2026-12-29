import { NavLink } from "react-router";

import type { Profile } from "~/lib/api/client";
import { t } from "~/lib/i18n";

const tabs = [
  { name: "all", path: "" },
  { name: "tracks", path: "/tracks" },
  { name: "playlists", path: "/sets", localOnly: true },
  { name: "reposts", path: "/reposts" },
  { name: "likes", path: "/likes" },
] as const;

/** Playlists stay on their own server, so accounts from other servers have no tab for them. */
export function ProfileTabs({ user }: { user: Profile }) {
  return (
    <nav className="tabs" aria-label={t("profile.sections")}>
      {tabs
        .filter((tab) => user.isLocal || !("localOnly" in tab))
        .map(({ name, path }) => (
          <NavLink key={name} to={user.path + path} end preventScrollReset>
            {t(`profile.tab.${name}`)}
          </NavLink>
        ))}
    </nav>
  );
}
