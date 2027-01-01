import { Link, useOutletContext } from "react-router";

import { TrackGrid } from "~/components/lists/track-grid";
import { Empty } from "~/components/ui/empty";
import { api, type Me } from "~/lib/api/client";
import { load } from "~/lib/api/server";
import { t } from "~/lib/i18n";

import type { Route } from "./+types/library.likes";

export const loader = ({ request }: Route.LoaderArgs) =>
  load(request, async (a) => a.listUserLikes({ params: { ref: (await a.getMe()).handle } }));

export default function Section({ loaderData }: Route.ComponentProps) {
  const me = useOutletContext<Me>();

  return (
    <TrackGrid
      first={loaderData}
      source="/library/likes"
      next={(cursor) => api.listUserLikes({ params: { ref: me.handle }, query: { cursor } })}
      empty={
        <Empty
          title={t("profile.noLikes")}
          action={
            <Link to="/" className="btn btn-solid btn-md">
              {t("profile.explore")}
            </Link>
          }
        >
          {t("profile.noLikesMineText")}
        </Empty>
      }
    />
  );
}
