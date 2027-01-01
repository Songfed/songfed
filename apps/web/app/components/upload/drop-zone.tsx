import { UploadSimple, WarningCircle } from "@phosphor-icons/react";
import { useRef, useState } from "react";

import { Button } from "~/components/ui/button";
import type { Instance } from "~/lib/api/client";
import { cx } from "~/lib/cx";
import { bytes, lasting } from "~/lib/format";
import { t } from "~/lib/i18n";

/** Takes an audio file by drag and drop or from the file picker. */
export function DropZone({
  limits,
  problem,
  onFile,
}: {
  limits: Instance["limits"];
  problem?: string;
  onFile: (file: File) => void;
}) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  return (
    <div
      className={cx("drop", over && "is-over")}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const file = e.dataTransfer.files[0];

        if (file) {
          onFile(file);
        }
      }}
    >
      <UploadSimple aria-hidden="true" />
      <h2>
        <span className="mouse-only">{t("upload.drop")}</span>
        <span className="touch-only">{t("upload.chooseTrack")}</span>
      </h2>
      <Button variant="solid" size="lg" onClick={() => input.current?.click()}>
        {t("upload.choose")}
      </Button>
      <input
        ref={input}
        type="file"
        accept={limits.audioTypes.join(",")}
        hidden
        data-testid="file"
        onChange={(e) => {
          const file = e.target.files?.[0];

          // Lets the same file be chosen again after a problem.
          e.target.value = "";

          if (file) {
            onFile(file);
          }
        }}
      />
      <p>
        {t("upload.limits", {
          size: bytes(limits.audioBytes),
          duration: lasting(limits.trackDurationSeconds),
        })}
      </p>
      {problem && (
        <p className="form-error" role="alert">
          <WarningCircle weight="fill" aria-hidden="true" /> {problem}
        </p>
      )}
    </div>
  );
}
