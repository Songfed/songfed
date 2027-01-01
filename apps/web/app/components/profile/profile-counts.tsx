import type { ReactNode } from "react";
import { NavLink } from "react-router";

import { FollowerCount } from "~/components/people/follower-count";
import type { Profile } from "~/lib/api/client";
import { count } from "~/lib/format";
import { t } from "~/lib/i18n";

export function ProfileCounts({ user }: { user: Profile }) {
  const { followers, following, tracks } = user.counts;

  return (
    <dl className="counts">
      <ProfileCount
        to={`${user.path}/followers`}
        label={t("profile.followers", { count: followers })}
      >
        <FollowerCount user={user} />
      </ProfileCount>
      <ProfileCount to={`${user.path}/following`} label={t("profile.following")}>
        {count(following)}
      </ProfileCount>
      <ProfileCount to={`${user.path}/tracks`} label={t("profile.tracks", { count: tracks })}>
        {count(tracks)}
      </ProfileCount>
    </dl>
  );
}

function ProfileCount({ to, label, children }: { to: string; label: string; children: ReactNode }) {
  return (
    <div>
      <dt>
        <NavLink to={to} preventScrollReset>
          {label}
        </NavLink>
      </dt>
      <dd>{children}</dd>
    </div>
  );
}
