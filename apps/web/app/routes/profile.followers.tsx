import { useOutletContext } from "react-router";

import { PeopleList } from "~/components/lists/people-list";
import { Empty } from "~/components/ui/empty";
import { api, type Profile } from "~/lib/api/client";
import { handleParam, load } from "~/lib/api/server";
import { t } from "~/lib/i18n";

import type { Route } from "./+types/profile.followers";

export const loader = ({ request, params }: Route.LoaderArgs) =>
  load(request, (a) => a.listFollowers({ params: { ref: handleParam(params.handle) } }));

export default function Followers({ loaderData }: Route.ComponentProps) {
  const user = useOutletContext<Profile>();

  return (
    <>
      <h2 className="section-title">{t("profile.followersTitle")}</h2>
      <PeopleList
        first={loaderData}
        next={(cursor) => api.listFollowers({ params: { ref: user.handle }, query: { cursor } })}
        empty={
          <Empty title={t("profile.noFollowers")}>
            {t("profile.noFollowersText", { name: user.displayName })}
          </Empty>
        }
      />
    </>
  );
}
