import { Link, useOutletContext } from "react-router";

import { PeopleList } from "~/components/lists/people-list";
import { Empty } from "~/components/ui/empty";
import { api, type Me } from "~/lib/api/client";
import { load } from "~/lib/api/server";
import { t } from "~/lib/i18n";

import type { Route } from "./+types/library.following";

export const loader = ({ request }: Route.LoaderArgs) =>
  load(request, async (a) => a.listFollowing({ params: { ref: (await a.getMe()).handle } }));

export default function Section({ loaderData }: Route.ComponentProps) {
  const me = useOutletContext<Me>();

  return (
    <PeopleList
      first={loaderData}
      next={(cursor) => api.listFollowing({ params: { ref: me.handle }, query: { cursor } })}
      empty={
        <Empty
          title={t("library.noFollowing")}
          action={
            <Link to="/" className="btn btn-solid btn-md">
              {t("profile.explore")}
            </Link>
          }
        >
          {t("library.noFollowingText")}
        </Empty>
      }
    />
  );
}
