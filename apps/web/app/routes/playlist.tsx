import { PlaylistView } from "~/components/playlist/playlist-view";
import { handleParam, load } from "~/lib/api/server";
import { embedMeta, embedPlaylist } from "~/lib/embed";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";
import { feedLink, feedPath } from "~/lib/rss";

import type { Route } from "./+types/playlist";

export const loader = ({ request, params }: Route.LoaderArgs) =>
  load(request, (a) =>
    a.getUserPlaylist({ params: { ref: handleParam(params.handle), slug: params.slug } }),
  );

export const meta: Route.MetaFunction = ({ loaderData: p, matches }) => {
  const root = rootOf(matches);

  return pageMeta(
    root,
    p
      ? {
          title: t("common.byArtist", { title: p.title, artist: p.user.displayName }),
          description:
            p.description ||
            t(`playlist.about.${p.kind}`, { artist: p.user.displayName, count: p.trackCount }),
          path: p.path,
          image: p.artworkUrl,
          type: "music.playlist",
          noindex: p.visibility !== "public",
          extra: [
            ...(p.visibility === "public"
              ? [feedLink((root?.origin ?? "") + feedPath(p), p.title)]
              : []),
            ...(p.visibility === "private"
              ? []
              : embedMeta(root?.origin ?? "", p.path, embedPlaylist(p))),
          ],
        }
      : { title: t("playlist.notFound"), noindex: true },
  );
};

export default function PlaylistPage({ loaderData }: Route.ComponentProps) {
  return <PlaylistView key={loaderData.id} initial={loaderData} />;
}
