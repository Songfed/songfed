import { isRouteErrorResponse } from "react-router";

import { EmbedGone } from "~/components/embed/embed-gone";
import { EmbedPlayer } from "~/components/embed/embed-player";
import { anonymous, load } from "~/lib/api/server";
import { trackArt } from "~/lib/cover";
import { t } from "~/lib/i18n";

import type { Route } from "./+types/embed.track";

/** Asked for without the visitor's cookie, so a private track never shows, not even to its owner. */
export const loader = ({ request, params }: Route.LoaderArgs) =>
  load(anonymous(request), async (a) => {
    const [track, comments] = await Promise.all([
      a.getTrack({ params }),
      a.listComments({ params, query: { sort: "timestamp", limit: 100 } }),
    ]);

    return { track, comments: comments.items };
  });

export const meta: Route.MetaFunction = ({ loaderData }) => [
  { title: loaderData?.track.title ?? t("track.notFound") },
  { name: "robots", content: "noindex" },
];

export const ErrorBoundary = ({ error }: Route.ErrorBoundaryProps) => (
  <EmbedGone missing={isRouteErrorResponse(error) && error.status < 500} />
);

export default function EmbeddedTrack({ loaderData: { track, comments } }: Route.ComponentProps) {
  return (
    <EmbedPlayer
      title={track.title}
      path={track.path}
      user={track.user}
      art={trackArt(track)}
      track={track}
      list={[track]}
      comments={comments}
    />
  );
}
