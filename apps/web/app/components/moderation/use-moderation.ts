import { useState } from "react";
import { useRevalidator } from "react-router";

import { toast, toastError } from "~/lib/toast";

/** Runs one moderation step at a time, says what happened, and loads the page's data again. */
export function useModeration(onDone: () => void) {
  const { revalidate } = useRevalidator();
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);

    try {
      await work();
      toast(done);
      onDone();
      await revalidate();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  };

  return { busy, run };
}
