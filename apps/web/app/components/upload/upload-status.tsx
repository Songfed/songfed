import { CheckCircle, WarningCircle } from "@phosphor-icons/react";

import { Button } from "~/components/ui/button";
import { cx } from "~/lib/cx";
import { bytes, percent } from "~/lib/format";
import { t } from "~/lib/i18n";

import type { UploadJob } from "./use-upload";

export function UploadStatus({
  job: { file, progress, track, error },
  onRetry,
  onDiscard,
}: {
  job: UploadJob;
  onRetry: () => void;
  onDiscard: () => void;
}) {
  const sent = track
    ? t("upload.done")
    : t("upload.sent", { percent: percent(progress), size: bytes(file.size) });

  return (
    <div className={cx("upload-status", error && "is-error")} role="status">
      <span className="upload-name">
        {error && <WarningCircle weight="fill" aria-hidden="true" />}
        {!error && track && <CheckCircle weight="fill" aria-hidden="true" />}
        {file.name}
      </span>
      <span>{error ?? sent}</span>
      {error && (
        <Button size="sm" variant="solid" onClick={onRetry}>
          {t("common.tryAgain")}
        </Button>
      )}
      <Button size="sm" onClick={onDiscard}>
        {track ? t("upload.discard") : t("common.cancel")}
      </Button>
      <progress value={progress} max={1} aria-label={t("upload.progress")} />
    </div>
  );
}
