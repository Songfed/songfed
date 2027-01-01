import { Heart } from "@phosphor-icons/react";

import type { Track } from "~/lib/api/client";
import { cx } from "~/lib/cx";
import { t } from "~/lib/i18n";
import { useLike } from "~/lib/social";

export function LikeNow({ track, mark }: { track: Track; mark?: boolean }) {
  const like = useLike(track);

  return (
    <button
      type="button"
      className={cx("icon-btn", like.on && "is-on")}
      data-like-now={mark || undefined}
      aria-label={t("track.like")}
      title={like.on ? t("track.unlike") : t("track.like")}
      aria-pressed={like.on}
      onClick={like.toggle}
    >
      <Heart weight="fill" />
    </button>
  );
}
