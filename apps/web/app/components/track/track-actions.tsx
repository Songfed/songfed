import { ArrowsClockwise, Heart, ShareFat } from "@phosphor-icons/react";
import { useState } from "react";

import { EmbedDialog } from "~/components/embed/embed-dialog";
import { AddToPlaylist } from "~/components/playlist/add-to-playlist";
import { ReportDialog } from "~/components/report-dialog";
import type { Track } from "~/lib/api/client";
import { useShare } from "~/lib/copy";
import { cx } from "~/lib/cx";
import { embedTrack } from "~/lib/embed";
import { t } from "~/lib/i18n";
import { useMe } from "~/lib/session";
import { useLike, useRepost } from "~/lib/social";

import { DeleteTrack } from "./delete-track";
import { FailedTrackActions } from "./failed-track-actions";
import { ToggleAction } from "./toggle-action";
import { type TrackDialog, TrackMenu } from "./track-menu";

interface TrackActionsProps {
  track: Track;
  /** Writes the names next to the icons. */
  labels?: boolean;
  /** For lists: bare icons, and on phones only the menu, which then holds everything. */
  row?: boolean;
}

export function TrackActions(props: TrackActionsProps) {
  const me = useMe();
  const { track } = props;

  if (track.state !== "failed") {
    return <WorkingTrackActions {...props} />;
  }

  return me?.id === track.user.id ? <FailedTrackActions track={track} /> : null;
}

function WorkingTrackActions({ track, labels = false, row = false }: TrackActionsProps) {
  const like = useLike(track);
  const repost = useRepost(track);
  const { share } = useShare();
  const [dialog, setDialog] = useState<TrackDialog | null>(null);
  const closeDialog = () => setDialog(null);
  const shared = { trackTitle: track.title, row, labels };

  return (
    <div className={cx("actions", row && "is-row")}>
      <ToggleAction {...shared} kind="like" icon={<Heart weight="fill" />} state={like} />
      <ToggleAction
        {...shared}
        kind="repost"
        icon={<ArrowsClockwise weight="bold" />}
        state={repost}
        disabled={track.visibility !== "public"}
      />
      {track.visibility !== "private" && !row && (
        <button
          type="button"
          className={cx("btn btn-plain btn-sm", !labels && "icon-only")}
          aria-label={t("common.share")}
          title={t("common.share")}
          onClick={() => share(track.path, track.title)}
        >
          <ShareFat weight="fill" />
          {labels && <span>{t("common.share")}</span>}
        </button>
      )}
      <TrackMenu track={track} row={row} onOpen={setDialog} />
      <AddToPlaylist track={track} open={dialog === "playlist"} onClose={closeDialog} />
      <EmbedDialog what={embedTrack(track)} open={dialog === "embed"} onClose={closeDialog} />
      <ReportDialog
        target={{ targetType: "track", targetId: track.id }}
        title={t("report.named", { name: track.title })}
        open={dialog === "report"}
        onClose={closeDialog}
      />
      <DeleteTrack track={track} open={dialog === "delete"} onClose={closeDialog} />
    </div>
  );
}
