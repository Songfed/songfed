import { AddMember } from "~/components/admin/add-member";
import { TeamRow } from "~/components/admin/team-row";
import { load } from "~/lib/api/server";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";

import type { Route } from "./+types/admin.team";

export const loader = ({ request }: Route.LoaderArgs) => load(request, (a) => a.adminListTeam());
export const meta: Route.MetaFunction = ({ matches }) =>
  pageMeta(rootOf(matches), { title: t("server.pages.team"), noindex: true });

export default function TeamSettings({ loaderData: { items } }: Route.ComponentProps) {
  return (
    <>
      <section>
        <h2>{t("team.title")}</h2>
        <p className="team-roles">{t("team.text")}</p>
        <ul className="blocks">
          {items.map((member) => (
            <TeamRow key={member.user.id} member={member} />
          ))}
        </ul>
      </section>
      <section>
        <h2>{t("team.addTitle")}</h2>
        <AddMember />
      </section>
    </>
  );
}
