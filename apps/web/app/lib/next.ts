import { useEffect, useRef, useSyncExternalStore } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";

import { useMe } from "./session";
import { finishIntent, type Intent } from "./social";

/**
 * Only paths on this site, so a crafted link cannot send people elsewhere after sign-in.
 * Browsers drop tabs and line breaks from addresses, which would turn "/⇥/" into "//".
 */
export const safeNext = (value: string | null) =>
  value && /^\/(?![/\\])[^\t\r\n]*$/.test(value) ? value : "/feed";

const never = () => () => {};

/** Leaves the sign-in pages as soon as there is an account, after doing what the person came to sign in for. */
export function useLeaveWhenSignedIn() {
  const me = useMe();
  const navigate = useNavigate();
  const { state } = useLocation();
  const [params] = useSearchParams();
  const next = params.get("next");
  // The server can't see history state, so the first render after a reload has none either.
  const intent = useSyncExternalStore(
    never,
    () => (state as { intent?: Intent } | null)?.intent ?? null,
    () => null,
  );
  const leaving = useRef(false);

  useEffect(() => {
    if (!me || leaving.current) {
      return;
    }

    leaving.current = true;
    void (async () => {
      if (intent) {
        await finishIntent(intent);
      }

      await navigate(safeNext(next), { replace: true });
    })();
  }, [me, navigate, next, intent]);

  return {
    query: next ? `?next=${encodeURIComponent(next)}` : "",
    intent,
    state: state as unknown,
  };
}
