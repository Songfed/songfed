import { CsvDownload, listName } from "~/components/settings/csv-lists";
import { FollowImport } from "~/components/settings/follow-import";
import { api } from "~/lib/api/client";
import { load } from "~/lib/api/server";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";
import { useInstance } from "~/lib/session";

import type { Route } from "./+types/settings.lists";

export const loader = ({ request }: Route.LoaderArgs) => load(request, (a) => a.getFollowImport());
export const meta: Route.MetaFunction = ({ matches }) =>
  pageMeta(rootOf(matches), { title: t("settings.pages.lists"), noindex: true });

export default function ListSettings({ loaderData }: Route.ComponentProps) {
  const { domain } = useInstance()!;

  return (
    <>
      <section>
        <h2>{t("settings.lists.importTitle")}</h2>
        <FollowImport first={loaderData} />
      </section>
      <section>
        <h2>{t("settings.lists.exportTitle")}</h2>
        <p className="note before-button">{t("settings.lists.exportHint")}</p>
        <CsvDownload name={listName("follows", domain)} get={() => api.exportFollows()}>
          {t("settings.lists.export")}
        </CsvDownload>
      </section>
    </>
  );
}
