import { useState } from "react";
import { Link } from "react-router";

import { Button } from "~/components/ui/button";
import { Byline } from "~/components/ui/byline";
import { Rich } from "~/components/ui/rich";
import { Time } from "~/components/ui/time";
import { api, type Report, type User } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { reasonLabel } from "~/lib/report-reasons";

import { LiftSuspension } from "./lift-suspension";
import { type ReportAction, ReportConfirm } from "./report-confirm";
import { useModeration } from "./use-moderation";

export function ReportItem({ report, suspended }: { report: Report; suspended: User[] }) {
  const [asking, setAsking] = useState<ReportAction | null>(null);
  const { busy, run } = useModeration(() => setAsking(null));
  const { track, comment, reporter } = report;
  const person = report.targetUser ?? track?.user ?? comment?.user ?? null;
  const isSuspended = !!person && suspended.some((u) => u.id === person.id);

  const setStatus = (status: Report["status"]) =>
    run(
      () => api.adminUpdateReport({ params: { id: report.id }, body: { status } }),
      t(`moderation.done.${status}`),
    );
  const askTo = (action: ReportAction, label: string) => (
    <Button size="sm" variant="danger" disabled={busy} onClick={() => setAsking(action)}>
      {label}
    </Button>
  );

  return (
    <li className="report">
      <p>
        <span className="badge">{reasonLabel(report.reason)}</span>{" "}
        <Rich
          text={`moderation.about.${report.targetType}`}
          values={{ person: person ? <Byline user={person} /> : t("moderation.deleted") }}
        />{" "}
        {isSuspended && <span className="badge">{t("moderation.suspended")}</span>}{" "}
        <Time iso={report.createdAt} />
      </p>
      {track && (
        <p>
          <Link to={track.path}>{track.title}</Link>
        </p>
      )}
      {comment && <p className="note-quote">{comment.text}</p>}
      {report.details && <p>{report.details}</p>}
      <p className="note">
        {t("moderation.reportedBy", {
          person: reporter ? `@${reporter.handle}` : t("moderation.deleted"),
        })}
      </p>
      <div className="form-actions">
        {report.status === "open" ? (
          <>
            <Button size="sm" variant="solid" disabled={busy} onClick={() => setStatus("resolved")}>
              {t("moderation.resolve")}
            </Button>
            <Button size="sm" disabled={busy} onClick={() => setStatus("dismissed")}>
              {t("moderation.dismiss")}
            </Button>
          </>
        ) : (
          <Button size="sm" disabled={busy} onClick={() => setStatus("open")}>
            {t("moderation.reopen")}
          </Button>
        )}
        {track && askTo("track", t("moderation.track.act"))}
        {comment && askTo("comment", t("moderation.comment.act"))}
        {person && isSuspended && <LiftSuspension user={person} />}
        {person && !isSuspended && askTo("suspend", t("moderation.suspend.account"))}
      </div>
      <ReportConfirm
        report={report}
        person={person}
        asking={asking}
        busy={busy}
        onClose={() => setAsking(null)}
        run={run}
      />
    </li>
  );
}
