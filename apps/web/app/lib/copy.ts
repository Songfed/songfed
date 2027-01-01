import { useSyncExternalStore } from "react";

import { t } from "~/lib/i18n";

import { useRoot } from "./session";
import { toast } from "./toast";

/** A link the browser refused to copy, shown in a dialog so it can be copied by hand. */
let refused: string | null = null;
const listeners = new Set<() => void>();
const show = (url: string | null) => {
  refused = url;
  listeners.forEach((fn) => fn());
};

export const closeRefused = () => show(null);
export const useRefused = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);

      return () => void listeners.delete(fn);
    },
    () => refused,
    () => null,
  );

async function copyLink(url: string) {
  try {
    await navigator.clipboard.writeText(url);
    toast(t("copy.copied"));
  } catch {
    show(url);
  }
}

/** `copy` always copies. `share` opens the phone's own share sheet where there is one. */
export function useShare() {
  const origin = useRoot()?.origin ?? "";

  return {
    copy: (path: string) => void copyLink(origin + path),
    share: (path: string, title: string) => {
      const url = origin + path;

      if (navigator.share && matchMedia("(pointer: coarse)").matches) {
        void navigator.share({ title, url }).catch(() => {});
      } else {
        void copyLink(url);
      }
    },
  };
}
