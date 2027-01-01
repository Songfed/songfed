import { useOutletContext } from "react-router";

import { More } from "~/components/lists/more";
import { SaveForm } from "~/components/settings/save-form";
import { SetAsideAccount } from "~/components/settings/set-aside-account";
import { api, type Me, type User } from "~/lib/api/client";
import { load } from "~/lib/api/server";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";
import { usePages } from "~/lib/use-pages";

import type { Route } from "./+types/settings.privacy";

export const loader = ({ request }: Route.LoaderArgs) =>
  load(request, async (a) => {
    const query = { limit: 50 };
    const [blocks, mutes] = await Promise.all([a.listBlocks({ query }), a.listMutes({ query })]);

    return { blocks, mutes };
  });
export const meta: Route.MetaFunction = ({ matches }) =>
  pageMeta(rootOf(matches), { title: t("settings.privacy.title"), noindex: true });

export default function PrivacySettings({ loaderData }: Route.ComponentProps) {
  const me = useOutletContext<Me>();
  const blocks = usePages(loaderData.blocks, (cursor) =>
    api.listBlocks({ query: { cursor, limit: 50 } }),
  );
  const mutes = usePages(loaderData.mutes, (cursor) =>
    api.listMutes({ query: { cursor, limit: 50 } }),
  );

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
        <h2>{t("settings.privacy.muted")}</h2>
        <SetAside
          pages={mutes}
          none={t("settings.privacy.noneMuted")}
          label={t("profile.unmute")}
          undo={api.unmute}
        />
      </section>
      <section>
        <h2>{t("settings.privacy.blocked")}</h2>
        <SetAside
          pages={blocks}
          none={t("settings.privacy.noneBlocked")}
          label={t("settings.unblock")}
          undo={api.unblock}
        />
      </section>
    </>
  );
}

function SetAside({
  pages,
  none,
  label,
  undo,
}: {
  pages: ReturnType<typeof usePages<User>>;
  none: string;
  label: string;
  undo: typeof api.unblock;
}) {
  if (!pages.items.length) {
    return <p className="note">{none}</p>;
  }

  return (
    <>
      <ul className="blocks">
        {pages.items.map((user) => (
          <SetAsideAccount key={user.id} user={user} label={label} undo={undo} />
        ))}
      </ul>
      <More pages={pages} auto={false} />
    </>
  );
}
