import { useState } from "react";
import { useRevalidator } from "react-router";

import { Button } from "~/components/ui/button";
import { api, type User } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { toast, toastError } from "~/lib/toast";

export function LiftSuspension({ user }: { user: User }) {
  const { revalidate } = useRevalidator();
  const [busy, setBusy] = useState(false);
  const lift = async () => {
    setBusy(true);

    try {
      await api.adminUnsuspendUser({ params: { ref: user.handle } });
      toast(t("moderation.lifted", { name: user.displayName }));
      await revalidate();
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button
      size="sm"
      busy={busy}
      onClick={lift}
      aria-label={t("moderation.liftOf", { name: user.displayName })}
    >
      {t("moderation.lift")}
    </Button>
  );
}
