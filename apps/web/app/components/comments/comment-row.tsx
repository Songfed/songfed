import { ArrowBendUpLeft, Flag, Trash } from "@phosphor-icons/react";
import { useState } from "react";

import { ReportDialog } from "~/components/report-dialog";
import { Avatar } from "~/components/ui/avatar";
import { Byline } from "~/components/ui/byline";
import { Time } from "~/components/ui/time";
import { api, type Comment, type Track } from "~/lib/api/client";
import { clock } from "~/lib/format";
import { t } from "~/lib/i18n";
import { player } from "~/lib/player/store";
import { removeWithUndo } from "~/lib/removed";
import { useMe } from "~/lib/session";
import { useRequireLogin } from "~/lib/social";

export function CommentRow({
  c,
  track,
  onReply,
}: {
  c: Comment;
  track: Track;
  onReply: () => void;
}) {
  const me = useMe();
  const requireLogin = useRequireLogin();
  const [report, setReport] = useState(false);
  const at = c.timestampMs === null ? null : c.timestampMs / 1000;

  return (
    <article className="comment" id={`comment-${c.id}`}>
      <Avatar user={c.user} size={40} link />
      <div className="comment-body">
        <p className="comment-head">
          <Byline user={c.user} />
          {c.user.id === track.user.id && <span className="badge">{t("comments.artist")}</span>}
          {at !== null && (
            <button
              type="button"
              className="comment-at"
              aria-label={t("comments.playFrom", { time: clock(at) })}
              onClick={() => player.play(track, [track], track.path, at)}
            >
              {clock(at)}
            </button>
          )}
        </p>
        <div className="comment-text" dangerouslySetInnerHTML={{ __html: c.html }} />
      </div>
      <div className="comment-side">
        <Time iso={c.createdAt} />
        <span className="comment-tools">
          <button
            type="button"
            className="icon-btn"
            aria-label={t("comments.replyTo", { name: c.user.displayName })}
            title={t("comments.reply")}
            onClick={() =>
              requireLogin({ to: "reply", name: c.user.displayName }, undefined, {
                path: `/ap/comments/${c.id}`,
                originalUrl: c.originalUrl,
              }) && onReply()
            }
          >
            <ArrowBendUpLeft weight="bold" />
          </button>
          {c.canDelete && (
            <button
              type="button"
              className="icon-btn"
              aria-label={t("comments.delete")}
              title={t("common.delete")}
              onClick={() =>
                removeWithUndo(c.id, t("comments.deleted"), () =>
                  api.deleteComment({ params: { id: c.id } }),
                )
              }
            >
              <Trash />
            </button>
          )}
          {me?.id !== c.user.id && (
            <button
              type="button"
              className="icon-btn"
              aria-label={t("comments.report")}
              title={t("common.report")}
              onClick={() => requireLogin({ to: "reportComment" }) && setReport(true)}
            >
              <Flag />
            </button>
          )}
        </span>
      </div>
      <ReportDialog
        target={{ targetType: "comment", targetId: c.id }}
        title={t("report.comment")}
        open={report}
        onClose={() => setReport(false)}
      />
    </article>
  );
}
