import type { Profile } from "~/lib/api/client";
import { count } from "~/lib/format";
import { useFollow } from "~/lib/social";

export function FollowerCount({ user }: { user: Profile }) {
  const { followers } = useFollow(user);

  return <>{count(followers)}</>;
}
