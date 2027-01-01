import {
  ArrowSquareOut,
  DotsThree,
  Flag,
  PencilSimple,
  Prohibit,
  Rss,
  ShareFat,
  SpeakerSimpleHigh,
  SpeakerSimpleSlash,
} from "@phosphor-icons/react";
import { Link } from "react-router";

import { FollowButton } from "~/components/people/follow-button";
import { Button } from "~/components/ui/button";
import { Menu } from "~/components/ui/menu";
import type { Profile } from "~/lib/api/client";
import { useShare } from "~/lib/copy";
import { safeUrl } from "~/lib/format";
import { t } from "~/lib/i18n";
import { feedPath } from "~/lib/rss";
import { useRequireLogin } from "~/lib/social";

import { useBlock } from "./use-block";

interface ProfileActionsProps {
  user: Profile;
  onBlock: () => void;
  onUnblock: () => void;
  onReport: () => void;
}

export function ProfileActions(props: ProfileActionsProps) {
  const { user } = props;
  const { share } = useShare();
  const isSelf = user.viewer?.isSelf;

  return (
    <div className="profile-actions">
      {isSelf ? (
        <Link to="/settings" className="btn btn-plain btn-md">
          <PencilSimple weight="fill" />
          <span>{t("profile.edit")}</span>
        </Link>
      ) : (
        <FollowButton user={user} size="md" />
      )}
      <Button
        size="md"
        icon={<ShareFat weight="fill" />}
        onClick={() => share(user.path, user.displayName)}
      >
        {t("common.share")}
      </Button>
      <ProfileMenu {...props} />
    </div>
  );
}

function ProfileMenu({ user, onBlock, onUnblock, onReport }: ProfileActionsProps) {
  const requireLogin = useRequireLogin();
  const { copy } = useShare();
  const isSelf = user.viewer?.isSelf;
  const original = safeUrl(user.originalUrl);
  const blocked = user.viewer?.blocking;
  const muted = user.viewer?.muting;
  const { mute, unmute } = useBlock(user);

  return (
    <Menu
      label={t("common.more")}
      className="btn btn-plain btn-md icon-only"
      trigger={<DotsThree weight="bold" />}
      items={[
        !!original && {
          label: t("common.openOn", { server: user.domain! }),
          icon: <ArrowSquareOut />,
          href: original,
        },
        user.isLocal && {
          label: t("common.copyRssLink"),
          icon: <Rss />,
          onSelect: () => copy(feedPath(user)),
        },
        !isSelf &&
          !blocked && {
            label: muted ? t("profile.unmute") : t("profile.mute"),
            icon: muted ? <SpeakerSimpleHigh /> : <SpeakerSimpleSlash />,
            onSelect: () => {
              if (!requireLogin({ to: "mute", name: user.displayName })) {
                return;
              }

              void (muted ? unmute() : mute());
            },
          },
        !isSelf && {
          label: blocked ? t("profile.unblock") : t("profile.block"),
          icon: <Prohibit />,
          danger: !blocked,
          onSelect: () => {
            if (!requireLogin({ to: "block", name: user.displayName })) {
              return;
            }

            if (blocked) {
              onUnblock();
            } else {
              onBlock();
            }
          },
        },
        !isSelf && {
          label: t("common.report"),
          icon: <Flag />,
          onSelect: () => requireLogin({ to: "report", name: user.displayName }) && onReport(),
        },
      ]}
    />
  );
}
