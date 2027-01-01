import { ImageSquare } from "@phosphor-icons/react";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { bytes } from "~/lib/format";
import { t } from "~/lib/i18n";
import { useInstance } from "~/lib/session";

/** Picks a square image and shows it before anything is sent. */
export function ImagePicker({
  current,
  onPick,
  onRemove,
  label,
  round,
  fallback,
  accept,
}: {
  current: string | null;
  onPick: (f: File | null) => void;
  label: string;
  round?: boolean;
  /** Offered while there is a picture. */
  onRemove?: () => void;
  /** What people see when no picture is chosen. */
  fallback?: ReactNode;
  /** Other file types than the server takes for pictures. */
  accept?: string[];
}) {
  const limits = useInstance()!.limits;
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const input = useRef<HTMLInputElement>(null);

  useEffect(
    () => () => {
      if (preview) {
        URL.revokeObjectURL(preview);
      }
    },
    [preview],
  );

  return (
    <div className={round ? "picker is-round" : "picker"}>
      <button
        type="button"
        className="picker-face"
        onClick={() => input.current?.click()}
        aria-label={t((preview ?? current) ? "image.replaceNamed" : "image.chooseNamed", {
          what: label,
        })}
      >
        {(preview ?? current) ? (
          <img src={preview ?? current!} alt="" />
        ) : (
          (fallback ?? <ImageSquare aria-hidden="true" />)
        )}
        <span>{(preview ?? current) ? t("image.replace") : t("image.choose")}</span>
      </button>
      <input
        ref={input}
        type="file"
        hidden
        accept={(accept ?? limits.imageTypes).join(",")}
        onChange={(e) => {
          const f = e.target.files?.[0];

          e.target.value = "";

          if (!f) {
            return;
          }

          if (f.size > limits.imageBytes) {
            return setError(t("image.tooLarge", { size: bytes(limits.imageBytes) }));
          }

          setError(undefined);
          setPreview(URL.createObjectURL(f));
          onPick(f);
        }}
      />
      {onRemove && (preview ?? current) && (
        <button
          type="button"
          className="text-btn"
          onClick={() => {
            setPreview(null);
            onPick(null);
            onRemove();
          }}
        >
          {t("image.remove", { what: label })}
        </button>
      )}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
