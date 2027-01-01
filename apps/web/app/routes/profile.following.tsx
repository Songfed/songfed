import { useOutletContext } from "react-router";

import { PeopleList } from "~/components/lists/people-list";
import { Empty } from "~/components/ui/empty";
import { api, type Profile } from "~/lib/api/client";
import { handleParam, load } from "~/lib/api/server";
import { t } from "~/lib/i18n";

import type { Route } from "./+types/profile.following";

export const loader = ({ request, params }: Route.LoaderArgs) =>
  load(request, (a) => a.listFollowing({ params: { ref: handleParam(params.handle) } }));

export default function Following({ loaderData }: Route.ComponentProps) {
  const user = useOutletContext<Profile>();

  return (
    <>
      <h2 className="section-title">{t("profile.following")}</h2>
      <PeopleList
        first={loaderData}
        next={(cursor) => api.listFollowing({ params: { ref: user.handle }, query: { cursor } })}
        empty={
          <Empty title={t("profile.noFollowing")}>
            {t("profile.noFollowingText", { name: user.displayName })}
          </Empty>
        }
      />
    </>
  );
}
