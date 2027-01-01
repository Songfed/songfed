import { NavLink } from "react-router";

import { Colophon } from "~/components/side/colophon";
import type { Policy } from "~/lib/api/client";
import { longDate } from "~/lib/format";
import { t } from "~/lib/i18n";
import { useInstance } from "~/lib/session";

/** The privacy policy or the terms, with a way to the other one. */
export function PolicyPage({ policy }: { policy: Policy }) {
  const { hasTerms } = useInstance()!;

  return (
    <div className="wrap policy">
      <h1 className="page-title">{t(`policy.${policy.kind}`)}</h1>
      {hasTerms && (
        <nav className="tabs" aria-label={t("policy.pages")}>
          <NavLink to="/privacy">{t("policy.privacy")}</NavLink>
          <NavLink to="/terms">{t("policy.terms")}</NavLink>
        </nav>
      )}
      {policy.updatedAt && (
        <p className="note">{t("policy.changed", { date: longDate(policy.updatedAt) })}</p>
      )}
      <article className="prose" dangerouslySetInnerHTML={{ __html: policy.html }} />
      <Colophon />
    </div>
  );
}
