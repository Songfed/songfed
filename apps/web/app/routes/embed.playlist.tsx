import { isRouteErrorResponse } from "react-router";

import { EmbedGone } from "~/components/embed/embed-gone";
import { EmbedPlayer } from "~/components/embed/embed-player";
import { EmbedTracks } from "~/components/embed/embed-tracks";
import { anonymous, load } from "~/lib/api/server";
import { playlistArt } from "~/lib/cover";
import { t } from "~/lib/i18n";
import { usePlayer } from "~/lib/player/store";

import type { Route } from "./+types/embed.playlist";

/** Asked for without the visitor's cookie, so private tracks are left out, also for their owner. */
export const loader = ({ request, params }: Route.LoaderArgs) =>
  load(anonymous(request), (a) => a.getPlaylist({ params }));

export const meta: Route.MetaFunction = ({ loaderData }) => [
  { title: loaderData?.title ?? t("playlist.notFound") },
  { name: "robots", content: "noindex" },
];

export const ErrorBoundary = ({ error }: Route.ErrorBoundaryProps) => (
  <EmbedGone missing={isRouteErrorResponse(error) && error.status < 500} />
);

export default function EmbeddedPlaylist({ loaderData: playlist }: Route.ComponentProps) {
  const current = usePlayer((s) => s.queue[s.index]?.id);
  const { tracks } = playlist;

  return (
    <EmbedPlayer
      title={playlist.title}
      path={playlist.path}
      user={playlist.user}
      art={playlistArt(playlist)}
      track={tracks.find((x) => x.id === current) ?? tracks.find((x) => x.state === "ready")}
      list={tracks}
    >
      <EmbedTracks playlist={playlist} />
    </EmbedPlayer>
  );
}
