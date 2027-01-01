import { type FormEvent, useState } from "react";

import { Artwork } from "~/components/ui/artwork";
import { Button } from "~/components/ui/button";
import { Field, FormError } from "~/components/ui/field";
import { ImagePicker } from "~/components/ui/image-picker";
import { api, type PlaylistDetail, type PlaylistKind, type Visibility } from "~/lib/api/client";
import { playlistArt } from "~/lib/cover";
import { t } from "~/lib/i18n";

import { playlistKinds } from "./playlist-kinds";

export function PlaylistEditForm({
  p,
  onDone,
  onCancel,
}: {
  p: PlaylistDetail;
  onDone: (p: PlaylistDetail) => void;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [artwork, setArtwork] = useState<File | null>(null);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);

    setBusy(true);

    try {
      let next = await api.updatePlaylist({
        params: { id: p.id },
        body: {
          title: String(f.get("title")),
          description: String(f.get("description")),
          kind: f.get("kind") as PlaylistKind,
          visibility: f.get("visibility") as Visibility,
        },
      });

      if (artwork) {
        next = await api.setPlaylistArtwork({ params: { id: p.id }, file: artwork });
      }

      onDone(next);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <form className="stack" onSubmit={submit}>
      <Field label={t("common.title")}>
        {(a) => (
          <input {...a} name="title" type="text" required maxLength={200} defaultValue={p.title} />
        )}
      </Field>
      <Field label={t("common.description")}>
        {(a) => (
          <textarea
            {...a}
            name="description"
            rows={4}
            maxLength={5000}
            defaultValue={p.description}
          />
        )}
      </Field>
      <div className="row-2">
        <Field label={t("playlist.type")}>
          {(a) => (
            <select {...a} name="kind" defaultValue={p.kind}>
              {playlistKinds.map((kind) => (
                <option key={kind} value={kind}>
                  {t(`playlist.kind.${kind}`)}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label={t("visibility.whoSees")}>
          {(a) => (
            <select {...a} name="visibility" defaultValue={p.visibility}>
              <option value="public">{t("visibility.everyone")}</option>
              <option value="unlisted">{t("visibility.link")}</option>
              <option value="private">{t("visibility.onlyMe")}</option>
            </select>
          )}
        </Field>
      </div>
      <div className="set-art">
        <p className="label">{t("playlist.artwork")}</p>
        <ImagePicker
          current={null}
          onPick={setArtwork}
          label={t("image.artwork")}
          fallback={<Artwork art={playlistArt(p)} />}
        />
        <p className="field-hint">
          {p.covers.length ? t("playlist.artworkMade") : t("playlist.artworkStays")}
        </p>
      </div>
      <FormError>{error}</FormError>
      <div className="dialog-actions">
        <Button onClick={onCancel}>{t("common.cancel")}</Button>
        <Button type="submit" variant="solid" busy={busy}>
          {t("playlist.save")}
        </Button>
      </div>
    </form>
  );
}
