import { useSyncExternalStore } from "react";

import { t } from "~/lib/i18n";

export interface Toast {
  id: number;
  text: string;
  tone: "info" | "error";
  action?: { label: string; run: () => void };
}

let toasts: Toast[] = [];
let next = 1;
const listeners = new Set<() => void>();
const empty: Toast[] = [];
const emit = () => listeners.forEach((fn) => fn());

export function dismiss(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

export function toast(
  text: string,
  opts: {
    tone?: Toast["tone"];
    action?: Toast["action"];
    /** Milliseconds on screen. */ for?: number;
  } = {},
) {
  const id = next++;

  toasts = [...toasts.slice(-2), { id, text, tone: opts.tone ?? "info", action: opts.action }];
  emit();
  setTimeout(() => dismiss(id), opts.for ?? (opts.action || opts.tone === "error" ? 8000 : 4000));
}

export const toastError = (err: unknown) =>
  toast(err instanceof Error ? err.message : t("common.failed"), { tone: "error" });
export const useToasts = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);

      return () => void listeners.delete(fn);
    },
    () => toasts,
    () => empty,
  );
