import { Dialog } from "~/components/ui/dialog";
import { FormError } from "~/components/ui/field";
import type { Track } from "~/lib/api/client";
import { t } from "~/lib/i18n";

import { NewPlaylistForm } from "./new-playlist-form";
import { PlaylistChecklist } from "./playlist-checklist";
import { usePlaylistsForTrack } from "./use-playlists-for-track";

export function AddToPlaylist({
  track,
  open,
  onClose,
}: {
  track: Track;
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={t("playlist.add")}>
      <PlaylistPicker track={track} onClose={onClose} />
    </Dialog>
  );
}

function PlaylistPicker({ track, onClose }: { track: Track; onClose: () => void }) {
  const picker = usePlaylistsForTrack(track);

  return (
    <>
      {picker.playlists === null && !picker.error && (
        <div className="skeleton-rows" aria-label={t("playlist.loading")}>
          <i />
          <i />
          <i />
        </div>
      )}
      {!!picker.playlists?.length && (
        <PlaylistChecklist playlists={picker.playlists} picker={picker} />
      )}
      <NewPlaylistForm track={track} onError={picker.setError} onDone={onClose}>
        <FormError>{picker.error}</FormError>
      </NewPlaylistForm>
    </>
  );
}
