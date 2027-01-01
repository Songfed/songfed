import { MusicNotes, Users } from "@phosphor-icons/react";

import type { Profile } from "~/lib/api/client";
import { count } from "~/lib/format";
import { t } from "~/lib/i18n";
import { useFollow } from "~/lib/social";

export function PersonStats({ user }: { user: Profile }) {
  const { followers } = useFollow(user);
  const { tracks } = user.counts;

  return (
    <span className="mini-stats">
      <span>
        <Users weight="fill" aria-hidden="true" />
        <span aria-hidden="true">{count(followers)}</span>
        <span className="sr">{t("counts.followers", { count: followers })}</span>
      </span>
      <span>
        <MusicNotes weight="fill" aria-hidden="true" />
        <span aria-hidden="true">{count(tracks)}</span>
        <span className="sr">{t("counts.tracks", { count: tracks })}</span>
      </span>
    </span>
  );
}
