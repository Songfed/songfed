import { useState } from "react";
import { useNavigate, useRevalidator } from "react-router";

import { api, type PlaylistDetail } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { toast, toastError } from "~/lib/toast";

/** The playlist as the page shows it, with the changes its owner makes to it. */
export function usePlaylistEditing(initial: PlaylistDetail) {
  const navigate = useNavigate();
  const { revalidate } = useRevalidator();
  const [changed, setChanged] = useState<PlaylistDetail | null>(null);
  const playlist = changed ?? initial;
  const { id, tracks } = playlist;

  /** Shows the new order at once, and goes back to the old one if the server refuses. */
  const arrange = async (trackIds: string[]) => {
    const order = trackIds.map((trackId) => tracks.find((t) => t.id === trackId)!);

    setChanged({ ...playlist, tracks: order });

    try {
      setChanged(await api.setPlaylistTracks({ params: { id }, body: { trackIds } }));
    } catch (err) {
      setChanged(playlist);
      toastError(err);
    }
  };

  return {
    playlist,
    moveTrack: (from: number, by: number) => {
      const ids = tracks.map((t) => t.id);
      const [moved] = ids.splice(from, 1);

      ids.splice(from + by, 0, moved!);
      void arrange(ids);
    },
    removeTrack: (trackId: string) =>
      void arrange(tracks.map((t) => t.id).filter((other) => other !== trackId)),
    /** After the edit form was saved. A new title can mean a new address. */
    showSaved: async (saved: PlaylistDetail) => {
      if (saved.path !== playlist.path) {
        return navigate(saved.path, { replace: true });
      }

      setChanged(saved);
      await revalidate();
    },
    deletePlaylist: async () => {
      try {
        await api.deletePlaylist({ params: { id } });
        toast(t("playlist.deleted", { title: playlist.title }));
        await navigate("/library/playlists");
      } catch (err) {
        toastError(err);
      }
    },
  };
}
