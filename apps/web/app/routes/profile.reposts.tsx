import { Link, useOutletContext } from "react-router";

import { TrackList } from "~/components/lists/track-list";
import { Empty } from "~/components/ui/empty";
import { api, type Profile } from "~/lib/api/client";
import { handleParam, load } from "~/lib/api/server";
import { t } from "~/lib/i18n";

import type { Route } from "./+types/profile.reposts";

export const loader = ({ request, params }: Route.LoaderArgs) =>
  load(request, (a) => a.listUserReposts({ params: { ref: handleParam(params.handle) } }));

export default function Reposts({ loaderData }: Route.ComponentProps) {
  const user = useOutletContext<Profile>();

  return (
    <TrackList
      first={loaderData}
      next={(cursor) => api.listUserReposts({ params: { ref: user.handle }, query: { cursor } })}
      source={`${user.path}/reposts`}
      empty={
        user.viewer?.isSelf ? (
          <Empty
            title={t("profile.noRepostsMine")}
            action={
              <Link className="btn btn-solid btn-md" to="/">
                {t("profile.explore")}
              </Link>
            }
          >
            {t("profile.noRepostsMineText")}
          </Empty>
        ) : (
          <Empty title={t("profile.noReposts")}>
            {t("profile.noRepostsText", { name: user.displayName })}
          </Empty>
        )
      }
    />
  );
}
