import { X } from "@phosphor-icons/react";
import { type ReactNode, useEffect, useId, useRef } from "react";

import { cx } from "~/lib/cx";
import { t } from "~/lib/i18n";

export function Dialog({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const d = ref.current;

    if (!d) {
      return;
    }

    if (open && !d.open) {
      d.showModal();
    }

    if (!open && d.open) {
      d.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={cx("dialog", wide && "dialog-wide")}
      aria-labelledby={id}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      {open && (
        <div className="dialog-in">
          <header>
            <h2 id={id}>{title}</h2>
            <button
              type="button"
              className="icon-btn"
              aria-label={t("common.close")}
              onClick={onClose}
            >
              <X />
            </button>
          </header>
          {children}
        </div>
      )}
    </dialog>
  );
}
