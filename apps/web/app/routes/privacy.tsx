import { PolicyPage } from "~/components/policy/policy-page";
import { load } from "~/lib/api/server";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";

import type { Route } from "./+types/privacy";

export const loader = ({ request }: Route.LoaderArgs) =>
  load(request, (a) => a.getPolicy({ params: { kind: "privacy" } }));

export const meta: Route.MetaFunction = ({ matches }) => {
  const root = rootOf(matches);

  return pageMeta(root, {
    title: t("policy.privacy"),
    description: t("policy.about.privacy", { site: root?.instance.name ?? "" }),
    path: "/privacy",
  });
};

export default function Privacy({ loaderData }: Route.ComponentProps) {
  return <PolicyPage policy={loaderData} />;
}
