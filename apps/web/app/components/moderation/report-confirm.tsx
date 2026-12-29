import { Confirm } from "~/components/ui/confirm";
import { api, type Report, type User } from "~/lib/api/client";
import { t } from "~/lib/i18n";

export type ReportAction = "suspend" | "track" | "comment";

/** The questions asked before a moderator removes something or suspends someone. */
export function ReportConfirm({
  report: { track, comment },
  person,
  asking,
  busy,
  onClose,
  run,
}: {
  report: Report;
  person: User | null;
  asking: ReportAction | null;
  busy: boolean;
  onClose: () => void;
  run: (work: () => Promise<unknown>, done: string) => Promise<void>;
}) {
  return (
    <>
      {track && (
        <Confirm
          open={asking === "track"}
          onClose={onClose}
          title={t("moderation.track.title")}
          keep={t("moderation.track.keep")}
          act={t("moderation.track.act")}
          busy={busy}
          onConfirm={() =>
            run(() => api.deleteTrack({ params: { id: track.id } }), t("moderation.track.done"))
          }
        >
          {t("moderation.track.text", { title: track.title, artist: track.user.displayName })}
        </Confirm>
      )}
      {comment && (
        <Confirm
          open={asking === "comment"}
          onClose={onClose}
          title={t("moderation.comment.title")}
          keep={t("moderation.comment.keep")}
          act={t("moderation.comment.act")}
          busy={busy}
          onConfirm={() =>
            run(
              () => api.deleteComment({ params: { id: comment.id } }),
              t("moderation.comment.done"),
            )
          }
        >
          {t("moderation.comment.text", { name: comment.user.displayName })}
        </Confirm>
      )}
      {person && (
        <Confirm
          open={asking === "suspend"}
          onClose={onClose}
          title={t("moderation.suspend.title", { name: person.displayName })}
          keep={t("common.cancel")}
          act={t("moderation.suspend.act")}
          busy={busy}
          onConfirm={() =>
            run(
              () => api.adminSuspendUser({ params: { ref: person.handle } }),
              t("moderation.suspend.done"),
            )
          }
        >
          {t(person.domain ? "moderation.suspend.remote" : "moderation.suspend.local")}
        </Confirm>
      )}
    </>
  );
}
