import { useRevalidator } from "react-router";

import { api, type Profile } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { toast, toastError } from "~/lib/toast";

/** Blocks, mutes and undoes both, says so, and loads the page again. */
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
    mute: () => run(() => api.mute({ params }), t("profile.muted", { name: displayName })),
    unmute: () => run(() => api.unmute({ params }), t("profile.unmuted", { name: displayName })),
  };
}
