import { useMemo, useState } from "react";

import { CommentBox } from "~/components/comments/comment-box";
import { CommentList } from "~/components/comments/comment-list";
import { FollowButton } from "~/components/people/follow-button";
import { PersonStats } from "~/components/people/person-stats";
import { Avatar } from "~/components/ui/avatar";
import { Byline } from "~/components/ui/byline";
import type { Comment, Page, Profile, Track, User } from "~/lib/api/client";
import { useRemoved } from "~/lib/removed";
import { useTimeLink } from "~/lib/use-time-link";

import { PublishedNotice } from "./published-notice";
import { TrackAbout } from "./track-about";
import { TrackActions } from "./track-actions";
import { TrackHero } from "./track-hero";
import { TrackSide } from "./track-side";
import { TrackStats } from "./track-stats";
import { useProcessing } from "./use-processing";

export interface TrackPageData {
  track: Track;
  artist: Profile;
  comments: Page<Comment>;
  /** Comments in the order they come in the track, for the waveform. */
  timed: Comment[];
  related: Track[];
  likers: User[];
  reposters: User[];
}

export function TrackView({ data }: { data: TrackPageData }) {
  const { track, artist, related } = data;

  useProcessing(track);
  /** The moment picked on the waveform, for the next comment. */
  const [pickedAt, setPickedAt] = useState<number | null>(null);
  /** Comments written on this page since it was loaded. */
  const [added, setAdded] = useState<Comment[]>([]);
  const addComment = (comment: Comment) => setAdded((before) => [comment, ...before]);
  const removed = useRemoved();
  const list = useMemo(
    () => [track, ...related.filter((t) => t.id !== track.id)],
    [track, related],
  );

  useTimeLink(track, list);
  const timed = useMemo(
    () => [...data.timed, ...added].filter((c) => !removed.has(c.id)),
    [data.timed, added, removed],
  );

  return (
    <>
      <TrackHero track={track} list={list} comments={timed} onPick={setPickedAt} />
      <div className="wrap split">
        <div className="main-col">
          <PublishedNotice track={track} />
          {track.state === "ready" && (
            <CommentBox track={track} at={pickedAt} onAt={setPickedAt} onDone={addComment} />
          )}
          <div className="track-bar">
            <TrackActions track={track} labels />
            <TrackStats track={track} />
          </div>
          <div className="track-info">
            <div className="artist">
              <Avatar user={artist} size={112} link />
              <Byline user={artist} />
              <PersonStats user={artist} />
              <FollowButton user={artist} />
            </div>
            <div className="track-text">
              <TrackAbout track={track} />
              {track.state !== "failed" && (
                <CommentList
                  track={track}
                  first={data.comments}
                  total={track.counts.comments}
                  extra={added}
                  onAdd={addComment}
                />
              )}
            </div>
          </div>
        </div>
        <TrackSide
          track={track}
          list={list}
          related={related}
          likers={data.likers}
          reposters={data.reposters}
        />
      </div>
    </>
  );
}
