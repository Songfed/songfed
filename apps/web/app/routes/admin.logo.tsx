import { SavedImage } from "~/components/settings/saved-image";
import { Mark } from "~/components/ui/mark";
import { api } from "~/lib/api/client";
import { bytes } from "~/lib/format";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";
import { useInstance } from "~/lib/session";

import type { Route } from "./+types/admin.logo";

export const meta: Route.MetaFunction = ({ matches }) =>
  pageMeta(rootOf(matches), { title: t("server.logoTitle"), noindex: true });

export default function LogoSettings() {
  const { logoUrl, limits } = useInstance()!;
  return (
    <section className="logo-settings">
      <SavedImage
        current={logoUrl}
        save={(file) => api.adminSetLogo({ file })}
        remove={() => api.adminDeleteLogo()}
        label={t("server.logo")}
        accept={[...limits.imageTypes, "image/svg+xml"]}
        fallback={<Mark />}
      />
      <div className="logo-help">
        <p>{t("server.logoText")}</p>
        <p className="note">{t("server.logoHint", { size: bytes(limits.imageBytes) })}</p>
      </div>
    </section>
  );
}
