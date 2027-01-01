import { WarningCircle, X } from "@phosphor-icons/react";

import { cx } from "~/lib/cx";
import { t } from "~/lib/i18n";
import { dismiss, useToasts } from "~/lib/toast";

export function Toasts() {
  const toasts = useToasts();

  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={cx("toast", toast.tone === "error" && "is-error")}>
          {toast.tone === "error" && <WarningCircle weight="fill" aria-hidden="true" />}
          <span>{toast.text}</span>
          {toast.action && (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                toast.action!.run();
                dismiss(toast.id);
              }}
            >
              {toast.action.label}
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            aria-label={t("common.dismiss")}
            onClick={() => dismiss(toast.id)}
          >
            <X weight="bold" />
          </button>
        </div>
      ))}
    </div>
  );
}
