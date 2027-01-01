import {
  Code,
  Copy,
  DotsThree,
  Heart,
  PencilSimple,
  Queue,
  Rss,
  ShareFat,
  Trash,
} from "@phosphor-icons/react";

import { Button } from "~/components/ui/button";
import { Menu } from "~/components/ui/menu";
import type { PlaylistDetail } from "~/lib/api/client";
import { useShare } from "~/lib/copy";
import { cx } from "~/lib/cx";
import { count } from "~/lib/format";
import { t } from "~/lib/i18n";
import { player } from "~/lib/player/store";
import { feedPath } from "~/lib/rss";
import { useLikePlaylist } from "~/lib/social";
import { toast } from "~/lib/toast";

const addToQueue = ({ tracks }: PlaylistDetail) => {
  const added = player.enqueue(tracks);

  toast(added ? t("playlist.queued", { count: added }) : t("playlist.alreadyQueued"));
};

export function PlaylistActions({
  playlist: p,
  mine,
  arranging,
  onArrange,
  onEdit,
  onEmbed,
  onDelete,
}: {
  playlist: PlaylistDetail;
  mine: boolean;
  arranging: boolean;
  onArrange: () => void;
  onEdit: () => void;
  onEmbed: () => void;
  onDelete: () => void;
}) {
  const like = useLikePlaylist(p);
  const { share, copy } = useShare();
  const canShare = p.visibility !== "private";

  return (
    <div className="actions">
      <button
        type="button"
        className={cx("btn btn-plain btn-sm", like.on && "is-on")}
        aria-pressed={like.on}
        aria-label={t("track.likeCount", { likes: count(like.count) })}
        title={like.on ? t("track.unlike") : t("track.like")}
        onClick={like.toggle}
      >
        <Heart weight="fill" />
        <span>{like.count ? count(like.count) : t("track.like")}</span>
      </button>
      {canShare && (
        <Button size="sm" icon={<ShareFat weight="fill" />} onClick={() => share(p.path, p.title)}>
          {t("common.share")}
        </Button>
      )}
      {mine && p.tracks.length > 0 && (
        <Button
          size="sm"
          aria-pressed={arranging}
          className={arranging ? "is-on" : undefined}
          onClick={onArrange}
        >
          {arranging ? t("common.done") : t("playlist.arrange")}
        </Button>
      )}
      <Menu
        label={t("common.more")}
        className="btn btn-plain btn-sm icon-only"
        trigger={<DotsThree weight="bold" />}
        items={[
          p.tracks.some((track) => track.state === "ready") && {
            label: t("playlist.queueAll"),
            icon: <Queue />,
            onSelect: () => addToQueue(p),
          },
          canShare && { label: t("common.copyLink"), icon: <Copy />, onSelect: () => copy(p.path) },
          canShare && { label: t("embed.label"), icon: <Code />, onSelect: onEmbed },
          p.visibility === "public" && {
            label: t("common.copyRssLink"),
            icon: <Rss />,
            onSelect: () => copy(feedPath(p)),
          },
          mine && { label: t("playlist.editDetails"), icon: <PencilSimple />, onSelect: onEdit },
          mine && {
            label: t("playlist.delete"),
            icon: <Trash />,
            danger: true,
            onSelect: onDelete,
          },
        ]}
      />
    </div>
  );
}
