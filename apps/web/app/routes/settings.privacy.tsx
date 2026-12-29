import { useOutletContext } from "react-router";

import { More } from "~/components/lists/more";
import { BlockedAccount } from "~/components/settings/blocked-account";
import { SaveForm } from "~/components/settings/save-form";
import { api, type Me } from "~/lib/api/client";
import { load } from "~/lib/api/server";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";
import { usePages } from "~/lib/use-pages";

import type { Route } from "./+types/settings.privacy";

export const loader = ({ request }: Route.LoaderArgs) =>
  load(request, (a) => a.listBlocks({ query: { limit: 50 } }));
export const meta: Route.MetaFunction = ({ matches }) =>
  pageMeta(rootOf(matches), { title: t("settings.privacy.title"), noindex: true });

export default function PrivacySettings({ loaderData }: Route.ComponentProps) {
  const me = useOutletContext<Me>();
  const blocks = usePages(loaderData, (cursor) => api.listBlocks({ query: { cursor, limit: 50 } }));
  return (
    <>
      <section>
        <h2>{t("settings.privacy.followers")}</h2>
        <SaveForm
          save={(f) => api.updateMe({ body: { requiresFollowApproval: f("approval") === "on" } })}
        >
          {() => (
            <label className="check">
              <input type="checkbox" name="approval" defaultChecked={me.requiresFollowApproval} />{" "}
              <span>
                {t("settings.privacy.approve")}
                <small>{t("settings.privacy.approveHint")}</small>
              </span>
            </label>
          )}
        </SaveForm>
      </section>
      <section>
        <h2>{t("settings.privacy.blocked")}</h2>
        {blocks.items.length ? (
          <ul className="blocks">
            {blocks.items.map((user) => (
              <BlockedAccount key={user.id} user={user} />
            ))}
          </ul>
        ) : (
          <p className="note">{t("settings.privacy.noneBlocked")}</p>
        )}
        <More pages={blocks} auto={false} />
      </section>
    </>
  );
}
