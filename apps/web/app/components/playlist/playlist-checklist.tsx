import { Artwork } from "~/components/ui/artwork";
import type { Playlist } from "~/lib/api/client";
import { playlistArt } from "~/lib/cover";
import { t } from "~/lib/i18n";

import type { usePlaylistsForTrack } from "./use-playlists-for-track";

/** The visitor's playlists, each with a box that puts the track in or takes it out. */
export function PlaylistChecklist({
  playlists,
  picker: { trackCount, holdsTrack, isWaiting, change },
}: {
  playlists: Playlist[];
  picker: ReturnType<typeof usePlaylistsForTrack>;
}) {
  return (
    <ul className="pick-list">
      {playlists.map((p) => (
        <li key={p.id}>
          <label>
            <Artwork art={playlistArt(p)} size={40} />
            <span>
              <b>{p.title}</b>
              <small>{t("counts.tracks", { count: trackCount(p) })}</small>
            </span>
            <input
              type="checkbox"
              checked={holdsTrack(p)}
              aria-busy={isWaiting(p) || undefined}
              onChange={(e) => void change(p, e.target.checked)}
            />
          </label>
        </li>
      ))}
    </ul>
  );
}
