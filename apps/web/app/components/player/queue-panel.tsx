import { useEffect, useRef } from "react";

import { t } from "~/lib/i18n";

import { QueueHeader, QueueItems } from "./queue-items";

export function QueuePanel({
  button,
  onClose,
}: {
  button: React.RefObject<HTMLButtonElement | null>;
  onClose: (back: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);

  close.current = onClose;
  useEffect(() => {
    ref.current?.querySelector(".is-current")?.scrollIntoView({ block: "center" });
    ref.current?.focus({ preventScroll: true });
    const outside = (e: PointerEvent) => {
      const t = e.target as Node;

      if (
        !ref.current?.contains(t) &&
        !button.current?.contains(t) &&
        !(t as Element).closest?.(".toasts")
      ) {
        close.current(false);
      }
    };

    addEventListener("pointerdown", outside);

    return () => removeEventListener("pointerdown", outside);
  }, [button]);

  return (
    <div
      ref={ref}
      className="queue"
      role="dialog"
      aria-label={t("player.queue")}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onClose(true);
        }
      }}
    >
      <QueueHeader onClose={() => onClose(true)} />
      <QueueItems />
    </div>
  );
}
