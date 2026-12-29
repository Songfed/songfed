import { Avatar } from "~/components/ui/avatar";
import { Byline } from "~/components/ui/byline";
import type { Profile } from "~/lib/api/client";

import { FollowButton } from "./follow-button";
import { PersonStats } from "./person-stats";

/** Sidebar suggestion. */
export function PersonMini({ user }: { user: Profile }) {
  return (
    <li className="person-mini">
      <Avatar user={user} size={48} link />
      <span className="mini-text">
        <Byline user={user} />
        <PersonStats user={user} />
      </span>
      <FollowButton user={user} />
    </li>
  );
}
