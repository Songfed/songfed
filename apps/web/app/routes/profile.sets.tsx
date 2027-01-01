import { Link, useOutletContext } from "react-router";

import { PlaylistGrid } from "~/components/lists/playlist-grid";
import { Empty } from "~/components/ui/empty";
import { api, type Profile } from "~/lib/api/client";
import { handleParam, load } from "~/lib/api/server";
import { t } from "~/lib/i18n";

import type { Route } from "./+types/profile.sets";

export const loader = ({ request, params }: Route.LoaderArgs) =>
  load(request, (a) => a.listUserPlaylists({ params: { ref: handleParam(params.handle) } }));

export default function Playlists({ loaderData }: Route.ComponentProps) {
  const user = useOutletContext<Profile>();

  return (
    <PlaylistGrid
      first={loaderData}
      next={(cursor) => api.listUserPlaylists({ params: { ref: user.handle }, query: { cursor } })}
      empty={
        user.viewer?.isSelf ? (
          <Empty
            title={t("profile.noPlaylistsMine")}
            action={
              <Link className="btn btn-solid btn-md" to="/">
                {t("profile.explore")}
              </Link>
            }
          >
            {t("profile.noPlaylistsMineText")}
          </Empty>
        ) : (
          <Empty title={t("profile.noPlaylists")}>
            {t("profile.noPlaylistsText", { name: user.displayName })}
          </Empty>
        )
      }
    />
  );
}
