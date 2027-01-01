import { type FormEvent, type ReactNode, useState } from "react";

import { Button } from "~/components/ui/button";
import { Field } from "~/components/ui/field";
import { api, type Track } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { toast } from "~/lib/toast";

/** Makes a playlist that starts with one track. */
export function NewPlaylistForm({
  track,
  onError,
  onDone,
  children,
}: {
  track: Track;
  onError: (message: string | undefined) => void;
  onDone: () => void;
  /** Shown above the button. */
  children?: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const create = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);

    setBusy(true);
    onError(undefined);

    try {
      const playlist = await api.createPlaylist({
        body: {
          title: String(form.get("title")),
          visibility: form.get("private") ? "private" : "public",
          trackIds: [track.id],
        },
      });

      toast(t("playlist.added", { title: playlist.title }));
      onDone();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={create} className="stack">
      <Field label={t("playlist.new")}>
        {(p) => (
          <input
            {...p}
            name="title"
            type="text"
            required
            maxLength={200}
            placeholder={t("playlist.titlePlaceholder")}
            autoComplete="off"
          />
        )}
      </Field>
      <label className="check">
        <input type="checkbox" name="private" /> {t("playlist.onlyI")}
      </label>
      {children}
      <div className="dialog-actions">
        <Button type="submit" variant="solid" busy={busy}>
          {t("playlist.create")}
        </Button>
      </div>
    </form>
  );
}
