import { useRevalidator } from "react-router";

import { api, type Profile } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { toast, toastError } from "~/lib/toast";

/** Blocks and unblocks an account, says so, and loads the page again. */
export function useBlock({ handle, displayName }: Profile) {
  const { revalidate } = useRevalidator();
  const run = async (work: () => Promise<unknown>, message: string, onDone?: () => void) => {
    try {
      await work();
      onDone?.();
      toast(message);
      await revalidate();
    } catch (err) {
      toastError(err);
    }
  };
  const params = { ref: handle };
  return {
    block: (onDone: () => void) =>
      run(() => api.block({ params }), t("profile.blocked", { name: displayName }), onDone),
    unblock: () =>
      run(() => api.unblock({ params }), t("profile.unblocked", { name: displayName })),
  };
}
