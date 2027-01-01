import { ArrowDown, ArrowUp, X } from "@phosphor-icons/react";

import { TrackLine } from "~/components/track/track-line";
import { Empty } from "~/components/ui/empty";
import type { PlaylistDetail } from "~/lib/api/client";
import { t } from "~/lib/i18n";

/** The numbered tracks of a playlist, with tools for changing their order when `arranging`. */
export function PlaylistTracks({
  playlist: { tracks, path },
  mine,
  arranging,
  onMove,
  onRemove,
}: {
  playlist: PlaylistDetail;
  mine: boolean;
  arranging: boolean;
  onMove: (index: number, by: 1 | -1) => void;
  onRemove: (trackId: string) => void;
}) {
  if (!tracks.length) {
    return (
      <Empty title={t("playlist.empty")}>
        {mine ? t("playlist.emptyMine") : t("playlist.emptyTheirs")}
      </Empty>
    );
  }

  return (
    <ol className="lines">
      {tracks.map((track, i) => (
        <TrackLine key={track.id} track={track} index={i} list={tracks} source={path}>
          {arranging ? (
            <span className="line-tools">
              <button
                type="button"
                className="icon-btn"
                aria-label={t("playlist.moveUp", { title: track.title })}
                disabled={i === 0}
                onClick={() => onMove(i, -1)}
              >
                <ArrowUp weight="bold" />
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label={t("playlist.moveDown", { title: track.title })}
                disabled={i === tracks.length - 1}
                onClick={() => onMove(i, 1)}
              >
                <ArrowDown weight="bold" />
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label={t("common.remove", { title: track.title })}
                onClick={() => onRemove(track.id)}
              >
                <X weight="bold" />
              </button>
            </span>
          ) : undefined}
        </TrackLine>
      ))}
    </ol>
  );
}
