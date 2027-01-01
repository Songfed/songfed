import { Check, Clock, UserPlus } from "@phosphor-icons/react";
import { useState } from "react";

import { Button } from "~/components/ui/button";
import type { FollowState, Profile } from "~/lib/api/client";
import { t, type TextKey } from "~/lib/i18n";
import { useFollow } from "~/lib/social";

const looks: Record<FollowState, { label: TextKey; icon: React.ReactNode; describe: TextKey }> = {
  none: {
    label: "people.follow",
    icon: <UserPlus weight="fill" />,
    describe: "people.followNamed",
  },
  requested: {
    label: "people.requested",
    icon: <Clock weight="fill" />,
    describe: "people.withdraw",
  },
  following: {
    label: "people.following",
    icon: <Check weight="bold" />,
    describe: "people.unfollow",
  },
};

export function FollowButton({ user, size = "sm" }: { user: Profile; size?: "sm" | "md" }) {
  const { state, toggle } = useFollow(user);
  const [busy, setBusy] = useState(false);

  if (user.viewer?.isSelf || user.viewer?.blocking) {
    return null;
  }

  const { label, icon, describe } = looks[state];

  return (
    <Button
      size={size}
      variant={state === "none" ? "solid" : "plain"}
      disabled={busy}
      aria-pressed={state !== "none"}
      className={state === "following" ? "is-on" : undefined}
      aria-label={t(describe, { name: user.displayName })}
      icon={icon}
      onClick={async () => {
        setBusy(true);
        await toggle();
        setBusy(false);
      }}
    >
      {t(label)}
    </Button>
  );
}
