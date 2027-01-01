import type { Texts } from "@app/i18n";
import { useLocation, useNavigate } from "react-router";

import { useMe, useRoot } from "../session";
import type { FlagKind } from "./likes";

/** What somebody was about to do when we asked them to sign in. Kept in the history entry, so no link can carry one. */
export interface Intent {
  /** One of the sentences in `why`. */
  to: keyof Texts["why"]["signIn"];
  /** The track, person or server in that sentence. */
  name?: string;
  /** Its address on its own server, where people with an account elsewhere can send that account. */
  address?: string;
  /** Done for them after signing in. Left out when it needs another choice, such as which playlist. */
  act?: { kind: FlagKind; id: string } | { kind: "follow"; handle: string };
}

interface Page {
  path: string;
  originalUrl: string | null;
}

/** The address of a person, track or comment that every other server can look up. */
export function useAddressOf() {
  const origin = useRoot()?.origin ?? "";

  return ({ path, originalUrl }: Page) => originalUrl ?? origin + path;
}

/** Sends signed-out people to log in, says why, and brings them back to this page. */
export function useRequireLogin() {
  const me = useMe();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const addressOf = useAddressOf();

  return (why?: Pick<Intent, "to" | "name">, act?: Intent["act"], page?: Page) => {
    if (me) {
      return true;
    }

    void navigate(`/login?next=${encodeURIComponent(pathname + search)}`, {
      state: why
        ? { intent: { ...why, act, address: page && addressOf(page) } satisfies Intent }
        : null,
    });

    return false;
  };
}
