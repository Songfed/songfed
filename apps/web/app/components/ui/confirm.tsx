import type { ReactNode } from "react";

import { Button } from "./button";
import { Dialog } from "./dialog";

/** One question, a way back and a red button. */
export function Confirm({
  open,
  onClose,
  title,
  keep,
  act,
  busy,
  onConfirm,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  keep: string;
  act: string;
  busy?: boolean;
  onConfirm: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={title}>
      <p>{children}</p>
      <div className="dialog-actions">
        <Button onClick={onClose}>{keep}</Button>
        <Button variant="danger" busy={busy} onClick={onConfirm}>
          {act}
        </Button>
      </div>
    </Dialog>
  );
}
