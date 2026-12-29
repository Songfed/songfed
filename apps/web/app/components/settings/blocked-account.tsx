import { useState } from "react";
import { useRevalidator } from "react-router";

import { Avatar } from "~/components/ui/avatar";
import { Button } from "~/components/ui/button";
import { Byline } from "~/components/ui/byline";
import { api, type User } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { toastError } from "~/lib/toast";

export function BlockedAccount({ user }: { user: User }) {
  const { revalidate } = useRevalidator();
  const [busy, setBusy] = useState(false);
  return (
    <li>
      <Avatar user={user} size={32} link />
      <Byline user={user} />
      <Button
        size="sm"
        busy={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await api.unblock({ params: { ref: user.handle } });
            await revalidate();
          } catch (err) {
            toastError(err);
            setBusy(false);
          }
        }}
      >
        {t("settings.unblock")}
      </Button>
    </li>
  );
}
