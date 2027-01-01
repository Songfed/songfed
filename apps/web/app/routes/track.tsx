import { TrackView } from "~/components/track/track-view";
import { handleParam, load } from "~/lib/api/server";
import { embedMeta, embedTrack } from "~/lib/embed";
import { licenseUrl, seconds, when } from "~/lib/format";
import { t } from "~/lib/i18n";
import { pageMeta, rootOf } from "~/lib/meta";

import type { Route } from "./+types/track";

export const loader = ({ request, params }: Route.LoaderArgs) =>
  load(request, async (a) => {
    const track = await a.getUserTrack({
      params: { ref: handleParam(params.handle), slug: params.slug },
    });
    const p = { params: { id: track.id } };
    const [artist, comments, timed, related, likers, reposters] = await Promise.all([
      a.getUser({ params: { ref: track.user.handle } }),
      a.listComments(p),
      a.listComments({ ...p, query: { sort: "timestamp", limit: 100 } }),
      a.listRelatedTracks({ ...p, query: { limit: 5 } }),
      a.listLikers({ ...p, query: { limit: 9 } }),
      a.listReposters({ ...p, query: { limit: 9 } }),
    ]);

    return {
      track,
      artist,
      comments,
      timed: timed.items,
      related: related.items,
      likers: likers.items,
      reposters: reposters.items,
    };
  });

export const meta: Route.MetaFunction = ({ loaderData, matches }) => {
  const root = rootOf(matches);

  if (!loaderData) {
    return pageMeta(root, { title: t("track.notFound"), noindex: true });
  }

  const track = loaderData.track;
  const url = (root?.origin ?? "") + track.path;
  const abs = (u: string | null) => (u ? new URL(u, url).href : undefined);

  return pageMeta(root, {
    title: t("common.byArtist", { title: track.title, artist: track.user.displayName }),
    description:
      track.description || t("track.about", { title: track.title, artist: track.user.displayName }),
    path: track.path,
    image: track.artworkUrl,
    type: "music.song",
    original: track.originalUrl,
    noindex: track.visibility !== "public",
    extra: [
      {
        tagName: "link",
        rel: "alternate",
        type: "application/activity+json",
        href: track.originalUrl ?? url,
      },
      ...(track.visibility !== "private" && track.state === "ready"
        ? embedMeta(root?.origin ?? "", track.path, embedTrack(track))
        : []),
      ...(track.streamUrl ? [{ property: "og:audio", content: abs(track.streamUrl)! }] : []),
      ...(track.durationMs
        ? [{ property: "music:duration", content: String(Math.round(seconds(track))) }]
        : []),
      ...(track.visibility === "public"
        ? [
            {
              "script:ld+json": {
                "@context": "https://schema.org",
                "@type": "MusicRecording",
                name: track.title,
                url: track.originalUrl ?? url,
                description: track.description,
                byArtist: {
                  "@type": "MusicGroup",
                  name: track.user.displayName,
                  url: track.user.originalUrl ?? (root?.origin ?? "") + track.user.path,
                },
                datePublished: when(track),
                duration: `PT${Math.round(seconds(track))}S`,
                genre: track.genre ?? undefined,
                keywords: track.tags.join(", ") || undefined,
                image: abs(track.artworkUrl),
                license: licenseUrl(track.license) ?? undefined,
                audio: track.streamUrl
                  ? { "@type": "AudioObject", contentUrl: abs(track.streamUrl) }
                  : undefined,
                interactionStatistic: [
                  ["ListenAction", track.counts.plays],
                  ["LikeAction", track.counts.likes],
                  ["CommentAction", track.counts.comments],
                ].map(([type, n]) => ({
                  "@type": "InteractionCounter",
                  interactionType: `https://schema.org/${type}`,
                  userInteractionCount: n,
                })),
              },
            },
          ]
        : []),
    ],
  });
};

export default function TrackPage({ loaderData }: Route.ComponentProps) {
  // Keyed so moving between tracks starts with a clean comment box and list.
  return <TrackView key={loaderData.track.id} data={loaderData} />;
}
