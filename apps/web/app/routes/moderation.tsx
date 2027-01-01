import { data, NavLink } from "react-router";

import { More } from "~/components/lists/more";
import { DomainBlocks } from "~/components/moderation/domain-blocks";
import { ReportItem } from "~/components/moderation/report-item";
import { SuspendedAccounts } from "~/components/moderation/suspended-accounts";
import { Empty } from "~/components/ui/empty";
import { api, type Report } from "~/lib/api/client";
import { load } from "~/lib/api/server";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";
import { usePages } from "~/lib/use-pages";

import type { Route } from "./+types/moderation";

const statuses: Status[] = ["open", "resolved", "dismissed"];

type Status = Report["status"];

export const loader = ({ request }: Route.LoaderArgs) =>
  load(request, async (a) => {
    const me = await a.getMe();

    if (me.role === "user") {
      throw data({ message: t("moderation.only") }, { status: 403 });
    }

    const asked = new URL(request.url).searchParams.get("status") ?? "";
    const status = statuses.find((s) => s === asked) ?? "open";
    const [reports, blocks, suspended] = await Promise.all([
      a.adminListReports({ query: { status } }),
      a.adminListDomainBlocks(),
      a.adminListSuspendedUsers({ query: { limit: 50 } }),
    ]);

    return { status, reports, suspended, blocks: blocks.items, isAdmin: me.role === "admin" };
  });
export const meta: Route.MetaFunction = ({ matches }) =>
  pageMeta(rootOf(matches), { title: t("nav.moderation"), noindex: true });

export default function Moderation({
  loaderData: { status, reports, suspended, blocks, isAdmin },
}: Route.ComponentProps) {
  const pages = usePages(reports, (cursor) => api.adminListReports({ query: { status, cursor } }));

  return (
    <div className="wrap narrow settings">
      <h1 className="page-title">{t("nav.moderation")}</h1>
      <section>
        <h2>{t("moderation.reports")}</h2>
        <nav className="tabs" aria-label={t("moderation.status.label")}>
          {statuses.map((value) => (
            <NavLink
              key={value}
              to={`/moderation?status=${value}`}
              className={() => (value === status ? "active" : "")}
              aria-current={value === status ? "page" : undefined}
            >
              {t(`moderation.status.${value}`)}
            </NavLink>
          ))}
        </nav>
        {pages.items.length ? (
          <ul className="reports">
            {pages.items.map((r) => (
              <ReportItem key={r.id} report={r} suspended={suspended.items} />
            ))}
          </ul>
        ) : (
          <Empty title={t(`moderation.none.${status}`)}>
            {status === "open" ? t("moderation.allDone") : undefined}
          </Empty>
        )}
        <More pages={pages} />
      </section>
      <SuspendedAccounts first={suspended} />
      <DomainBlocks blocks={blocks} isAdmin={isAdmin} />
    </div>
  );
}
