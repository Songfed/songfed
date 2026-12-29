import { LanguagePicker } from "~/components/settings/language-picker";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";

import type { Route } from "./+types/settings.language";

export const meta: Route.MetaFunction = ({ matches }) =>
  pageMeta(rootOf(matches), { title: t("language.label"), noindex: true });

export default function LanguageSettings() {
  return (
    <section>
      <LanguagePicker />
    </section>
  );
}
