import brand from "@app/brand";
import { Link } from "react-router";

import { t } from "~/lib/i18n";
import { useInstance } from "~/lib/session";

export function Colophon() {
  const instance = useInstance();

  return (
    <footer className="colophon">
      <p>
        {instance?.name && instance.name !== brand.name
          ? t("side.runs", { site: instance.name, software: brand.name })
          : t("side.software", { software: brand.name })}
      </p>
      <p>
        <Link to="/privacy">{t("side.privacy")}</Link>
        {instance?.hasTerms && <Link to="/terms">{t("side.terms")}</Link>}
        {brand.websiteUrl && <a href={brand.websiteUrl}>{t("side.about")}</a>}
        {brand.repositoryUrl && <a href={brand.repositoryUrl}>{t("side.source")}</a>}
        <a href="/api/openapi.json">{t("side.api")}</a>
        {instance?.contactEmail && (
          <a href={`mailto:${instance.contactEmail}`}>{t("side.contact")}</a>
        )}
      </p>
    </footer>
  );
}
