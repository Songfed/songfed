import { useState } from "react";

import { Avatar } from "~/components/ui/avatar";
import { Button } from "~/components/ui/button";
import { Byline } from "~/components/ui/byline";
import { api, type User } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { toastError } from "~/lib/toast";

export function FollowRequest({ user }: { user: User }) {
  const [state, setState] = useState<"open" | "busy" | "accepted" | "declined">("open");
  const answer = async (yes: boolean) => {
    setState("busy");

    try {
      await (yes ? api.acceptFollowRequest : api.rejectFollowRequest)({
        params: { ref: user.handle },
      });
      setState(yes ? "accepted" : "declined");
    } catch (err) {
      toastError(err);
      setState("open");
    }
  };

  return (
    <li>
      <Avatar user={user} size={40} link />
      <Byline user={user} />
      {state === "accepted" || state === "declined" ? (
        <span className="note" role="status">
          {state === "accepted" ? t("people.accepted") : t("people.declined")}
        </span>
      ) : (
        <span className="request-actions">
          <Button
            size="sm"
            variant="solid"
            disabled={state === "busy"}
            onClick={() => answer(true)}
            aria-label={t("people.acceptNamed", { name: user.displayName })}
          >
            {t("people.accept")}
          </Button>
          <Button
            size="sm"
            disabled={state === "busy"}
            onClick={() => answer(false)}
            aria-label={t("people.declineNamed", { name: user.displayName })}
          >
            {t("people.decline")}
          </Button>
        </span>
      )}
    </li>
  );
}
