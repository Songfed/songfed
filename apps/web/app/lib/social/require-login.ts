import type { Texts } from "@app/i18n";
import { useLocation, useNavigate } from "react-router";

import { useMe } from "../session";
import type { FlagKind } from "./likes";

/** What somebody was about to do when we asked them to sign in. Kept in the history entry, so no link can carry one. */
export interface Intent {
  /** One of the sentences in `why`. */
  to: keyof Texts["why"]["signIn"];
  /** The track, person or server in that sentence. */
  name?: string;
  /** Done for them after signing in. Left out when it needs another choice, such as which playlist. */
  act?: { kind: FlagKind; id: string } | { kind: "follow"; handle: string };
}

/** Sends signed-out people to log in, says why, and brings them back to this page. */
export function useRequireLogin() {
  const me = useMe();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  return (why?: Pick<Intent, "to" | "name">, act?: Intent["act"]) => {
    if (me) return true;
    void navigate(`/login?next=${encodeURIComponent(pathname + search)}`, {
      state: why ? { intent: { ...why, act } satisfies Intent } : null,
    });
    return false;
  };
}
