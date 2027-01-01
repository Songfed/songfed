import type { ReactNode } from "react";

import { cx } from "~/lib/cx";
import { count } from "~/lib/format";
import { t } from "~/lib/i18n";

const names = {
  like: { on: "track.unlike", off: "track.like", named: "track.likeNamed" },
  repost: { on: "track.undoRepost", off: "track.repost", named: "track.repostNamed" },
} as const;

/** Like or Repost, with its number. In a list row it is a bare icon that names the track. */
export function ToggleAction({
  kind,
  icon,
  state,
  trackTitle,
  row,
  labels,
  disabled,
}: {
  kind: keyof typeof names;
  icon: ReactNode;
  state: { on: boolean; count: number; toggle: () => Promise<void> };
  trackTitle: string;
  row: boolean;
  labels: boolean;
  disabled?: boolean;
}) {
  const name = t(names[kind].off);
  const total = count(state.count);
  const withCount =
    kind === "like"
      ? t("track.likeCount", { likes: total })
      : t("track.repostCount", { reposts: total });

  return (
    <button
      type="button"
      className={cx(row ? "icon-btn wide-only" : "btn btn-plain btn-sm", state.on && "is-on")}
      aria-pressed={state.on}
      aria-label={row ? t(names[kind].named, { title: trackTitle }) : withCount}
      title={state.on ? t(names[kind].on) : name}
      onClick={state.toggle}
      disabled={disabled}
    >
      {icon}
      {!row && <span>{labels && !state.count ? name : total}</span>}
    </button>
  );
}
