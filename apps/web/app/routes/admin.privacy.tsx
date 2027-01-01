import { PolicyEditor } from "~/components/admin/policy-editor";
import { load } from "~/lib/api/server";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";

import type { Route } from "./+types/admin.privacy";

export const meta: Route.MetaFunction = ({ matches }) =>
  pageMeta(rootOf(matches), { title: t("policy.privacy"), noindex: true });

export const loader = ({ request }: Route.LoaderArgs) =>
  load(request, (a) => a.adminGetPolicy({ params: { kind: "privacy" } }));

export default function PrivacySettings({ loaderData }: Route.ComponentProps) {
  return <PolicyEditor key="privacy" policy={loaderData} />;
}
