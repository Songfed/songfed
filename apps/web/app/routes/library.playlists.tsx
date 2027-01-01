import { Link, useOutletContext } from "react-router";

import { PlaylistGrid } from "~/components/lists/playlist-grid";
import { Empty } from "~/components/ui/empty";
import { api, type Me } from "~/lib/api/client";
import { load } from "~/lib/api/server";
import { t } from "~/lib/i18n";

import type { Route } from "./+types/library.playlists";

export const loader = ({ request }: Route.LoaderArgs) =>
  load(request, async (a) => {
    const me = await a.getMe();
    const [mine, liked] = await Promise.all([
      a.listUserPlaylists({ params: { ref: me.handle } }),
      a.listLikedPlaylists(),
    ]);

    return { mine, liked };
  });

export default function Section({ loaderData: { mine, liked } }: Route.ComponentProps) {
  const me = useOutletContext<Me>();
  const both = mine.items.length > 0 && liked.items.length > 0;

  if (!mine.items.length && !liked.items.length) {
    return (
      <Empty
        title={t("profile.noPlaylists")}
        action={
          <Link to="/" className="btn btn-solid btn-md">
            {t("profile.explore")}
          </Link>
        }
      >
        {t("library.noPlaylistsText")}
      </Empty>
    );
  }

  return (
    <>
      {mine.items.length > 0 && (
        <section className="library-part">
          {both && <h2>{t("library.yours")}</h2>}
          <PlaylistGrid
            first={mine}
            next={(cursor) =>
              api.listUserPlaylists({ params: { ref: me.handle }, query: { cursor } })
            }
            empty={null}
          />
        </section>
      )}
      {liked.items.length > 0 && (
        <section className="library-part">
          <h2>{t("library.liked")}</h2>
          <PlaylistGrid
            first={liked}
            next={(cursor) => api.listLikedPlaylists({ query: { cursor } })}
            empty={null}
          />
        </section>
      )}
    </>
  );
}
