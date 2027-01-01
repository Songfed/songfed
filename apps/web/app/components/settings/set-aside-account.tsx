import { useState } from "react";
import { useRevalidator } from "react-router";

import { Avatar } from "~/components/ui/avatar";
import { Button } from "~/components/ui/button";
import { Byline } from "~/components/ui/byline";
import type { User } from "~/lib/api/client";
import { toastError } from "~/lib/toast";

/** A blocked or muted account, with the button that takes it back. */
export function SetAsideAccount({
  user,
  label,
  undo,
}: {
  user: User;
  label: string;
  undo: (input: { params: { ref: string } }) => Promise<unknown>;
}) {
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
            await undo({ params: { ref: user.handle } });
            await revalidate();
          } catch (err) {
            toastError(err);
            setBusy(false);
          }
        }}
      >
        {label}
      </Button>
    </li>
  );
}
