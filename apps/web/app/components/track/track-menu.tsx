import {
  ArrowsClockwise,
  ArrowSquareOut,
  ChartBar,
  Code,
  Copy,
  DotsThree,
  DownloadSimple,
  Flag,
  Heart,
  ListPlus,
  PencilSimple,
  Queue,
  Trash,
} from "@phosphor-icons/react";

import { Menu, type MenuItem } from "~/components/ui/menu";
import type { Track } from "~/lib/api/client";
import { useShare } from "~/lib/copy";
import { safeUrl } from "~/lib/format";
import { t } from "~/lib/i18n";
import { player } from "~/lib/player/store";
import { useMe } from "~/lib/session";
import { useLike, useRepost, useRequireLogin } from "~/lib/social";
import { toast } from "~/lib/toast";

export type TrackDialog = "playlist" | "embed" | "report" | "delete";
type Items = (MenuItem | false)[];

/** On phones a list row shows only the menu, so it holds Like and Repost too. */
function usePhoneItems(track: Track): Items {
  const like = useLike(track);
  const repost = useRepost(track);

  return [
    {
      label: like.on ? t("track.unlike") : t("track.like"),
      icon: <Heart />,
      className: "narrow-only",
      onSelect: () => void like.toggle(),
    },
    track.visibility === "public" && {
      label: repost.on ? t("track.undoRepost") : t("track.repost"),
      icon: <ArrowsClockwise />,
      className: "narrow-only",
      onSelect: () => void repost.toggle(),
    },
  ];
}

function useListenerItems(track: Track, open: (dialog: TrackDialog) => void): Items {
  const { copy } = useShare();
  const requireLogin = useRequireLogin();
  const download = safeUrl(track.downloadUrl);
  const original = safeUrl(track.originalUrl);

  return [
    track.state === "ready" && {
      label: t("track.playNext"),
      icon: <Queue />,
      onSelect: () => {
        player.playNext(track);
        toast(t("track.queued"));
      },
    },
    {
      label: t("playlist.add"),
      icon: <ListPlus />,
      onSelect: () => requireLogin({ to: "addToPlaylist", name: track.title }) && open("playlist"),
    },
    track.visibility !== "private" && {
      label: t("common.copyLink"),
      icon: <Copy />,
      onSelect: () => copy(track.path),
    },
    track.visibility !== "private" &&
      track.state === "ready" && {
        label: t("embed.label"),
        icon: <Code />,
        onSelect: () => open("embed"),
      },
    !!download && {
      label: t("track.download"),
      icon: <DownloadSimple />,
      href: track.downloadUrl!,
    },
    !!track.user.domain &&
      !!original && {
        label: t("common.openOn", { server: track.user.domain }),
        icon: <ArrowSquareOut />,
        href: original,
      },
  ];
}

const ownerItems = (track: Track, open: (dialog: TrackDialog) => void): Items => [
  { label: t("track.edit"), icon: <PencilSimple />, to: `${track.path}/edit` },
  { label: t("stats.title"), icon: <ChartBar />, to: `/stats?track=${track.id}` },
  { label: t("common.delete"), icon: <Trash />, danger: true, onSelect: () => open("delete") },
];

export function TrackMenu({
  track,
  row,
  onOpen,
}: {
  track: Track;
  row: boolean;
  onOpen: (dialog: TrackDialog) => void;
}) {
  const me = useMe();
  const requireLogin = useRequireLogin();
  const phoneItems = usePhoneItems(track);
  const listenerItems = useListenerItems(track, onOpen);
  const report: MenuItem = {
    label: t("common.report"),
    icon: <Flag />,
    onSelect: () => requireLogin({ to: "report", name: track.title }) && onOpen("report"),
  };

  return (
    <Menu
      label={row ? t("track.moreNamed", { title: track.title }) : t("common.more")}
      className={row ? "icon-btn" : "btn btn-plain btn-sm icon-only"}
      trigger={<DotsThree weight="bold" />}
      items={[
        ...(row ? phoneItems : []),
        ...listenerItems,
        ...(me?.id === track.user.id ? ownerItems(track, onOpen) : [report]),
      ]}
    />
  );
}
