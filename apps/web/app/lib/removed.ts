import { useSyncExternalStore } from "react";

import { t } from "~/lib/i18n";

import { toast, toastError } from "./toast";

/** Ids hidden from lists right away, while the real delete waits long enough to be undone. */
let removed: ReadonlySet<string> = new Set();
const none: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();
const change = (id: string, on: boolean) => {
  const next = new Set(removed);

  if (on) {
    next.add(id);
  } else {
    next.delete(id);
  }

  removed = next;
  listeners.forEach((fn) => fn());
};

export const useRemoved = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);

      return () => void listeners.delete(fn);
    },
    () => removed,
    () => none,
  );

const WAIT = 7000;

export function removeWithUndo(id: string, text: string, commit: () => Promise<unknown>) {
  let open = true;
  const done = () => {
    open = false;
    clearTimeout(timer);
    removeEventListener("pagehide", run);
  };
  const run = () => {
    if (!open) {
      return;
    }

    done();
    commit().catch((err: unknown) => {
      change(id, false);
      toastError(err);
    });
  };
  const timer = setTimeout(run, WAIT);

  addEventListener("pagehide", run);
  change(id, true);
  toast(text, {
    action: {
      label: t("common.undo"),
      run: () => {
        if (open) {
          done();
          change(id, false);
        }
      },
    },
    for: WAIT,
  });
}
