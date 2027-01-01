import { Link, useOutletContext } from "react-router";

import { TrackList } from "~/components/lists/track-list";
import { Empty } from "~/components/ui/empty";
import { api, type Profile } from "~/lib/api/client";
import { handleParam, load } from "~/lib/api/server";
import { t } from "~/lib/i18n";

import type { Route } from "./+types/profile.tracks";

export const loader = ({ request, params }: Route.LoaderArgs) =>
  load(request, (a) => a.listUserTracks({ params: { ref: handleParam(params.handle) } }));

export default function Tracks({ loaderData }: Route.ComponentProps) {
  const user = useOutletContext<Profile>();

  return (
    <TrackList
      first={loaderData}
      next={(cursor) => api.listUserTracks({ params: { ref: user.handle }, query: { cursor } })}
      source={`${user.path}/tracks`}
      empty={
        user.viewer?.isSelf ? (
          <Empty
            title={t("profile.noTracksMine")}
            action={
              <Link className="btn btn-solid btn-md" to="/upload">
                {t("profile.upload")}
              </Link>
            }
          >
            {t("profile.noTracksMineText")}
          </Empty>
        ) : (
          <Empty title={t("profile.noTracks")}>
            {t("profile.noTracksText", { name: user.displayName })}
          </Empty>
        )
      }
    />
  );
}
