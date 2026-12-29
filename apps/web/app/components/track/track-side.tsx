import { ArrowsClockwise, Heart } from "@phosphor-icons/react";

import { SideBlock } from "~/components/lists/side-block";
import { Colophon } from "~/components/side/colophon";
import type { Track, User } from "~/lib/api/client";
import { count } from "~/lib/format";
import { t } from "~/lib/i18n";

import { PeopleFaces } from "./people-faces";
import { TrackMini } from "./track-mini";

/** The side column of a track page: related tracks and who liked and reposted it. */
export function TrackSide({
  track,
  list,
  related,
  likers,
  reposters,
}: {
  track: Track;
  list: Track[];
  related: Track[];
  likers: User[];
  reposters: User[];
}) {
  return (
    <aside className="side" aria-label={t("track.related")}>
      {related.length > 0 && (
        <SideBlock title={t("track.relatedTracks")}>
          <ul>
            {related.map((t) => (
              <TrackMini key={t.id} track={t} list={list} source={track.path} />
            ))}
          </ul>
        </SideBlock>
      )}
      <PeopleFaces
        title={t("track.likedBy", { people: count(track.counts.likes) })}
        icon={<Heart weight="fill" />}
        people={likers}
      />
      <PeopleFaces
        title={t("track.repostedBy", { people: count(track.counts.reposts) })}
        icon={<ArrowsClockwise weight="bold" />}
        people={reposters}
      />
      <Colophon />
    </aside>
  );
}
