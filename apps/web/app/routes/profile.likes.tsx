import { Link, useOutletContext } from "react-router";

import { TrackList } from "~/components/lists/track-list";
import { Empty } from "~/components/ui/empty";
import { api, type Profile } from "~/lib/api/client";
import { handleParam, load } from "~/lib/api/server";
import { t } from "~/lib/i18n";

import type { Route } from "./+types/profile.likes";

export const loader = ({ request, params }: Route.LoaderArgs) =>
  load(request, (a) => a.listUserLikes({ params: { ref: handleParam(params.handle) } }));

export default function Likes({ loaderData }: Route.ComponentProps) {
  const user = useOutletContext<Profile>();

  return (
    <TrackList
      first={loaderData}
      next={(cursor) => api.listUserLikes({ params: { ref: user.handle }, query: { cursor } })}
      source={`${user.path}/likes`}
      empty={
        user.viewer?.isSelf ? (
          <Empty
            title={t("profile.noLikesMine")}
            action={
              <Link className="btn btn-solid btn-md" to="/">
                {t("profile.explore")}
              </Link>
            }
          >
            {t("profile.noLikesMineText")}
          </Empty>
        ) : (
          <Empty title={t("profile.noLikes")}>
            {t("profile.noLikesText", { name: user.displayName })}
          </Empty>
        )
      }
    />
  );
}
