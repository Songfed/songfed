import { useState } from "react";

import { EmbedDialog } from "~/components/embed/embed-dialog";
import { Colophon } from "~/components/side/colophon";
import { Avatar } from "~/components/ui/avatar";
import { Byline } from "~/components/ui/byline";
import { Confirm } from "~/components/ui/confirm";
import { Dialog } from "~/components/ui/dialog";
import type { PlaylistDetail } from "~/lib/api/client";
import { embedPlaylist } from "~/lib/embed";
import { t } from "~/lib/i18n";
import { useMe } from "~/lib/session";

import { PlaylistActions } from "./playlist-actions";
import { PlaylistEditForm } from "./playlist-edit-form";
import { PlaylistHero } from "./playlist-hero";
import { PlaylistTracks } from "./playlist-tracks";
import { usePlaylistEditing } from "./use-playlist-editing";

export function PlaylistView({ initial }: { initial: PlaylistDetail }) {
  const me = useMe();
  const { playlist, moveTrack, removeTrack, showSaved, deletePlaylist } =
    usePlaylistEditing(initial);
  const [dialog, setDialog] = useState<"edit" | "embed" | "delete" | null>(null);
  const [arranging, setArranging] = useState(false);
  const mine = me?.id === playlist.user.id;
  const closeDialog = () => setDialog(null);

  return (
    <>
      <PlaylistHero playlist={playlist} />
      <div className="wrap split">
        <div className="main-col">
          <div className="track-bar">
            <PlaylistActions
              playlist={playlist}
              mine={mine}
              arranging={arranging}
              onArrange={() => setArranging((on) => !on)}
              onEdit={() => setDialog("edit")}
              onEmbed={() => setDialog("embed")}
              onDelete={() => setDialog("delete")}
            />
          </div>
          {playlist.description && <p className="prose pre">{playlist.description}</p>}
          <PlaylistTracks
            playlist={playlist}
            mine={mine}
            arranging={arranging}
            onMove={moveTrack}
            onRemove={removeTrack}
          />
        </div>
        <aside className="side">
          <div className="artist">
            <Avatar user={playlist.user} size={112} link />
            <Byline user={playlist.user} />
          </div>
          <Colophon />
        </aside>
      </div>
      <Dialog open={dialog === "edit"} onClose={closeDialog} title={t("playlist.edit")}>
        <PlaylistEditForm
          p={playlist}
          onDone={(saved) => {
            closeDialog();
            void showSaved(saved);
          }}
          onCancel={closeDialog}
        />
      </Dialog>
      <EmbedDialog what={embedPlaylist(playlist)} open={dialog === "embed"} onClose={closeDialog} />
      <Confirm
        open={dialog === "delete"}
        onClose={closeDialog}
        title={t("playlist.deleteTitle")}
        keep={t("playlist.keep")}
        act={t("playlist.delete")}
        onConfirm={deletePlaylist}
      >
        {t("playlist.deleteText", { title: playlist.title })}
      </Confirm>
    </>
  );
}
