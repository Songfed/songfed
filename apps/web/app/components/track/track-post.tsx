import { Link } from "react-router";

import { Artwork } from "~/components/ui/artwork";
import { Byline } from "~/components/ui/byline";
import { Tag } from "~/components/ui/tag";
import { Time } from "~/components/ui/time";
import { Waveform } from "~/components/waveform/waveform";
import type { FeedItem, Track, User } from "~/lib/api/client";
import { trackArt } from "~/lib/cover";
import { when } from "~/lib/format";
import { t } from "~/lib/i18n";

import { PlayButton } from "./play-button";
import { PlayError } from "./play-error";
import { PrivacyBadge } from "./privacy-badge";
import { ProcessingNote } from "./processing-note";
import { RepostedBy } from "./reposted-by";
import { TrackActions } from "./track-actions";
import { TrackStats } from "./track-stats";

/** The full feed entry: artwork, play, waveform, actions. */
export function TrackPost({
  track,
  list,
  source,
  item,
  reposters,
  heading: H = "h2",
}: {
  track: Track;
  list: Track[];
  source: string;
  item?: FeedItem;
  reposters?: User[];
  heading?: "h2" | "h3";
}) {
  return (
    <article
      className="post"
      aria-label={t("common.byArtist", { title: track.title, artist: track.user.displayName })}
    >
      {item?.type === "repost" && <RepostedBy people={reposters ?? [item.actor]} at={item.at} />}
      <div className="post-body">
        <Link to={track.path} className="post-art" tabIndex={-1} aria-hidden="true">
          <Artwork art={trackArt(track)} />
        </Link>
        <div className="post-main">
          <div className="post-head">
            <PlayButton track={track} list={list} source={source} />
            <div className="post-titles">
              <Byline user={track.user} />
              <H className="post-title">
                <Link to={track.path}>{track.title}</Link>
              </H>
            </div>
            <div className="post-meta">
              <Time iso={when(track)} />
              {track.visibility !== "public" ? (
                <PrivacyBadge value={track.visibility} />
              ) : (
                track.genre && <Tag name={track.genre} genre />
              )}
            </div>
          </div>
          {track.state === "ready" ? (
            <Waveform track={track} list={list} source={source} />
          ) : (
            <ProcessingNote track={track} />
          )}
          <PlayError track={track} />
          <div className="post-foot">
            <TrackActions track={track} />
            <TrackStats track={track} />
          </div>
        </div>
      </div>
    </article>
  );
}
