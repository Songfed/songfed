import { GlobeSimple } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";

import { Button } from "~/components/ui/button";
import { Rich } from "~/components/ui/rich";
import { api, ApiError } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { useMe } from "~/lib/session";
import type { Intent } from "~/lib/social";

/**
 * Asks another server for a person or track. It starts by itself when this server
 * found nothing (`auto`); otherwise a person starts it, because it is slow.
 */
export function RemoteLookup({ q, auto }: { q: string; auto: boolean }) {
  const me = useMe();
  const navigate = useNavigate();
  const { search } = useLocation();
  const starts = auto && Boolean(me);
  const [busy, setBusy] = useState(starts);
  const [problem, setProblem] = useState<string>();
  const host = q.startsWith("http") ? new URL(q).host : q.split("@").at(-1)!;
  const left = useRef(false);
  const lookUp = async () => {
    setBusy(true);
    setProblem(undefined);

    try {
      const found = await api.resolve({ query: { q } });

      if (left.current) {
        return;
      }

      // Back must not return to a search that would jump here again.
      await navigate(found.type === "user" ? found.user.path : found.track.path, {
        replace: starts,
      });
    } catch (err) {
      const missing = err instanceof ApiError && err.status === 404;

      setProblem(missing ? t("search.missing", { server: host }) : (err as Error).message);
      setBusy(false);
    }
  };
  const started = useRef(false);

  useEffect(() => {
    left.current = false;

    if (starts && !started.current) {
      started.current = true;
      void lookUp();
    }

    return () => {
      left.current = true;
    };
    // Only once: the search page makes a new component for every query.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!me) {
    return (
      <p className="remote">
        <GlobeSimple aria-hidden="true" />
        <span>
          <Rich
            text="search.signIn"
            values={{ server: host }}
            tags={{
              signIn: (label) => (
                <Link
                  to={`/login?next=${encodeURIComponent(`/search${search}`)}`}
                  state={{ intent: { to: "lookUp", name: host } satisfies Intent }}
                >
                  {label}
                </Link>
              ),
            }}
          />
        </span>
      </p>
    );
  }

  const label = problem ? t("common.tryAgain") : t("search.lookUp");

  return (
    <div className="remote">
      <GlobeSimple aria-hidden="true" />
      <span>
        {problem ? (
          <span role="alert">{problem}</span>
        ) : (
          t(busy ? "search.asking" : "search.lookOn", { server: host })
        )}
      </span>
      <Button variant="solid" busy={busy} onClick={lookUp}>
        {label}
      </Button>
    </div>
  );
}
