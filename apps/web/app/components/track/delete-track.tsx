import { useState } from "react";
import { useNavigate, useRevalidator } from "react-router";

import { Confirm } from "~/components/ui/confirm";
import { api, type Track } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { player } from "~/lib/player/store";
import { toast, toastError } from "~/lib/toast";

/** Asks, deletes the track, and leaves its page when it is the one that is open. */
export function DeleteTrack({
  track,
  open,
  onClose,
}: {
  track: Track;
  open: boolean;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const { revalidate } = useRevalidator();
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    setBusy(true);

    try {
      await api.deleteTrack({ params: { id: track.id } });
      onClose();

      if (player.track?.id === track.id) {
        player.reset();
      }

      toast(t("track.deleted", { title: track.title }));

      if (location.pathname.startsWith(track.path)) {
        await navigate(track.user.path);
      } else {
        await revalidate();
      }
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Confirm
      open={open}
      onClose={onClose}
      title={t("track.deleteTitle")}
      keep={t("track.keep")}
      act={t("track.delete")}
      busy={busy}
      onConfirm={remove}
    >
      {t("track.deleteText", { title: track.title })}
    </Confirm>
  );
}
