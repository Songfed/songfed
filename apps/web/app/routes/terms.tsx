import { PolicyPage } from "~/components/policy/policy-page";
import { load } from "~/lib/api/server";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";

import type { Route } from "./+types/terms";

export const loader = ({ request }: Route.LoaderArgs) =>
  load(request, (a) => a.getPolicy({ params: { kind: "terms" } }));

export const meta: Route.MetaFunction = ({ matches }) => {
  const root = rootOf(matches);

  return pageMeta(root, {
    title: t("policy.terms"),
    description: t("policy.about.terms", { site: root?.instance.name ?? "" }),
    path: "/terms",
  });
};

export default function Terms({ loaderData }: Route.ComponentProps) {
  return <PolicyPage policy={loaderData} />;
}
