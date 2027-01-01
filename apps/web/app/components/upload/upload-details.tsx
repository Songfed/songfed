import { useRef, useState } from "react";
import { useNavigate } from "react-router";

import { TrackForm } from "~/components/track-form/track-form";
import { Confirm } from "~/components/ui/confirm";
import { LeaveGuard } from "~/components/ui/leave-guard";
import type { License, Track } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { saveTrack } from "~/lib/save-track";

import { UploadStatus } from "./upload-status";
import type { UploadJob } from "./use-upload";

const titleFrom = (fileName: string) =>
  fileName
    .replace(/\.[^.]+$/, "")
    .replace(/_+/g, " ")
    .trim();

/** The track's details, which can be written while the file is still uploading. */
export function UploadDetails({
  job,
  license,
  finished,
  onRetry,
  onDiscard,
}: {
  job: UploadJob;
  license: License;
  /** Waits for the upload, and starts it again when it had failed. */
  finished: (job: UploadJob) => Promise<Track>;
  onRetry: () => void;
  onDiscard: () => void;
}) {
  const navigate = useNavigate();
  const [discarding, setDiscarding] = useState(false);
  const published = useRef(false);
  // The texts differ once the file has arrived, because then there is a track to keep or delete.
  const stage = job.track ? "uploaded" : "uploading";

  return (
    <>
      <h1 className="page-title">{t("upload.details")}</h1>
      <UploadStatus job={job} onRetry={onRetry} onDiscard={() => setDiscarding(true)} />
      <TrackForm
        track={job.track}
        ready={false}
        defaults={{ title: titleFrom(job.file.name), license, visibility: "public" }}
        submitLabel={t("upload.publish")}
        onSave={async (details, artwork) => {
          const track = await finished(job);
          const saved = await saveTrack(track.id, details, artwork);

          published.current = true;
          await navigate(saved.path, { state: { published: true } });
        }}
        extra={
          !job.track && (
            <p className="note">
              {job.error ? t("upload.publishRetries") : t("upload.publishNow")}
            </p>
          )
        }
      />
      <Confirm
        open={discarding}
        onClose={() => setDiscarding(false)}
        title={t(`upload.${stage}.discardTitle`)}
        keep={t(`upload.${stage}.keep`)}
        act={t(`upload.${stage}.discard`)}
        onConfirm={onDiscard}
      >
        {t(`upload.${stage}.discardText`)}
      </Confirm>
      <LeaveGuard
        leaving={() => !published.current}
        title={t("upload.leave")}
        keep={t("upload.stay")}
      >
        {t(`upload.${stage}.leaveText`)}
      </LeaveGuard>
    </>
  );
}
