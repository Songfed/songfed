import { GlobeSimple } from "@phosphor-icons/react";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";

import { Button } from "~/components/ui/button";
import { Rich } from "~/components/ui/rich";
import { api, ApiError } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { useMe } from "~/lib/session";
import type { Intent } from "~/lib/social";

/** Asking another server is slow and has side effects, so a person starts it. */
export function RemoteLookup({ q }: { q: string }) {
  const me = useMe();
  const navigate = useNavigate();
  const { search } = useLocation();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const host = q.startsWith("http") ? new URL(q).host : q.split("@").at(-1)!;
  if (!me)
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
  const lookUp = async () => {
    setBusy(true);
    setProblem(undefined);
    try {
      const found = await api.resolve({ query: { q } });
      await navigate(found.type === "user" ? found.user.path : found.track.path);
    } catch (err) {
      const missing = err instanceof ApiError && err.status === 404;
      setProblem(missing ? t("search.missing", { server: host }) : (err as Error).message);
      setBusy(false);
    }
  };
  const label = problem ? t("common.tryAgain") : t("search.lookUp");
  return (
    <div className="remote">
      <GlobeSimple aria-hidden="true" />
      <span>
        {problem ? <span role="alert">{problem}</span> : t("search.lookOn", { server: host })}
      </span>
      <Button variant="solid" busy={busy} onClick={lookUp}>
        {busy ? t("search.asking", { server: host }) : label}
      </Button>
    </div>
  );
}
