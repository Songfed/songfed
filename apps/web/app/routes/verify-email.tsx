import { useEffect, useRef, useState } from "react";
import { Link, useRevalidator, useSearchParams } from "react-router";

import { Empty } from "~/components/ui/empty";
import { api } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";

import type { Route } from "./+types/verify-email";

export const meta: Route.MetaFunction = ({ matches }) => [
  ...pageMeta(rootOf(matches), { title: t("auth.confirmTitle"), noindex: true }),
  { name: "referrer", content: "no-referrer" },
];

export default function VerifyEmail() {
  const token = useSearchParams()[0].get("token");
  const { revalidate } = useRevalidator();
  const [state, setState] = useState<"busy" | "done" | "failed">(token ? "busy" : "failed");
  const started = useRef(false);

  useEffect(() => {
    // The token works once, and effects run twice in development.
    if (!token || started.current) {
      return;
    }

    started.current = true;
    api.verifyEmail({ body: { token } }).then(
      () => {
        setState("done");
        void revalidate();
      },
      () => setState("failed"),
    );
  }, [token, revalidate]);

  if (state === "busy") {
    return (
      <Empty page title={t("auth.confirming")}>
        {t("auth.confirmingText")}
      </Empty>
    );
  }

  if (state === "done") {
    return (
      <Empty
        page
        title={t("auth.confirmed")}
        action={
          <Link className="btn btn-solid btn-md" to="/">
            {t("auth.startListening")}
          </Link>
        }
      >
        {t("auth.confirmedText")}
      </Empty>
    );
  }

  return (
    <Empty
      page
      title={t("auth.broken")}
      action={
        <Link className="btn btn-solid btn-md" to="/settings/sign-in">
          {t("auth.toSettings")}
        </Link>
      }
    >
      {t("auth.brokenText")}
    </Empty>
  );
}
