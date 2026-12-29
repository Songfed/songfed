import { SpinnerGap, WarningCircle } from "@phosphor-icons/react";

import type { Track } from "~/lib/api/client";
import { cx } from "~/lib/cx";
import { t } from "~/lib/i18n";

export const ProcessingNote = ({ track }: { track: Track }) => (
  <p className={cx("processing", track.state === "failed" ? "is-failed" : "is-busy")} role="status">
    {track.state === "failed" ? (
      <>
        <WarningCircle weight="fill" aria-hidden="true" />
        <span>{track.processingError ?? t("track.unreadable")}</span>
      </>
    ) : (
      <>
        <SpinnerGap weight="bold" aria-hidden="true" /> {t("track.processing")}
      </>
    )}
  </p>
);
