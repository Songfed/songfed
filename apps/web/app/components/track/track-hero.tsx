import { Artwork, HeroBackground } from "~/components/ui/artwork";
import { Byline } from "~/components/ui/byline";
import { Tag } from "~/components/ui/tag";
import { Time } from "~/components/ui/time";
import { Waveform } from "~/components/waveform/waveform";
import type { Comment, Track } from "~/lib/api/client";
import { trackArt } from "~/lib/cover";
import { when } from "~/lib/format";
import { t } from "~/lib/i18n";

import { PlayButton } from "./play-button";
import { PlayError } from "./play-error";
import { PrivacyBadge } from "./privacy-badge";
import { ProcessingNote } from "./processing-note";

/** The dark top of a track page: play button, title, artwork and the big waveform. */
export function TrackHero({
  track,
  list,
  comments,
  onPick,
}: {
  track: Track;
  /** What plays after this track. */
  list: Track[];
  comments: Comment[];
  onPick: (seconds: number) => void;
}) {
  return (
    <section className="hero on-dark" aria-label={t("track.label")}>
      <HeroBackground src={track.artworkUrl} seed={track.title} />
      <div className="wrap hero-in">
        <div className="hero-head">
          <PlayButton track={track} list={list} source={track.path} size={64} />
          <div className="labels">
            <h1>
              <span>{track.title}</span>
            </h1>
            <p>
              <span>
                <Byline user={track.user} />
              </span>
            </p>
          </div>
          <div className="hero-meta">
            <Time iso={when(track)} />
            {track.genre && <Tag name={track.genre} genre />}
            <PrivacyBadge value={track.visibility} />
          </div>
        </div>
        <div className="hero-art">
          <Artwork art={trackArt(track)} eager />
        </div>
        <div className="hero-wave">
          {track.state === "ready" ? (
            <Waveform
              track={track}
              list={list}
              source={track.path}
              size="hero"
              comments={comments}
              onPick={onPick}
            />
          ) : (
            <ProcessingNote track={track} />
          )}
          <PlayError track={track} />
        </div>
      </div>
    </section>
  );
}
