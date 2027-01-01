import { type FormEvent, type ReactNode, useRef, useState } from "react";
import { Link } from "react-router";

import { Artwork } from "~/components/ui/artwork";
import { Button } from "~/components/ui/button";
import { FormError } from "~/components/ui/field";
import { ImagePicker } from "~/components/ui/image-picker";
import { LeaveGuard } from "~/components/ui/leave-guard";
import {
  ApiError,
  type License,
  type Track,
  type TrackUpdate,
  type Visibility,
} from "~/lib/api/client";
import { trackArt } from "~/lib/cover";
import { t } from "~/lib/i18n";
import { useDirty } from "~/lib/use-dirty";

import { readDetails } from "./read-details";
import { SharingFields } from "./sharing-fields";
import {
  DescriptionField,
  type FieldErrors,
  GenreAndTags,
  LicenseField,
  SlugField,
  TitleField,
} from "./track-text-fields";

/** A new picture, null to take the old one away, or undefined to leave it alone. */
type ArtworkChange = File | null | undefined;

export function TrackForm({
  track,
  defaults,
  submitLabel,
  extra,
  cancelTo,
  ready = true,
  onSave,
}: {
  /** Null while the file is still uploading; the details can be written meanwhile. */
  track: Track | null;
  defaults?: { title?: string; license?: License; visibility?: Visibility };
  submitLabel: string;
  extra?: ReactNode;
  /** Where Cancel leads. Without it there is no Cancel button. */
  cancelTo?: string;
  ready?: boolean;
  onSave: (details: TrackUpdate, artwork: ArtworkChange) => Promise<void>;
}) {
  const [artwork, setArtwork] = useState<ArtworkChange>();
  const form = useDirty();
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [fields, setFields] = useState<FieldErrors>({});
  const visibility = track?.publishedAt
    ? track.visibility
    : (defaults?.visibility ?? track?.visibility ?? "public");

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const details = readDetails(e.currentTarget, track);

    setBusy(true);
    setError(undefined);
    setFields({});
    saving.current = true;

    try {
      await onSave(details, artwork);
    } catch (err) {
      setError((err as Error).message);

      if (err instanceof ApiError) {
        setFields(err.fields);
      }

      setBusy(false);
      saving.current = false;
    }
  };

  return (
    <form ref={form.ref} className="track-form" onSubmit={submit} onChange={form.check}>
      {cancelTo && (
        <LeaveGuard leaving={() => !saving.current && (form.dirty || artwork !== undefined)}>
          {t("trackForm.unsaved")}
        </LeaveGuard>
      )}
      <ImagePicker
        current={artwork === null ? null : (track?.artworkUrl ?? null)}
        onPick={(file) => setArtwork(file ?? undefined)}
        onRemove={() => setArtwork(track?.artworkUrl ? null : undefined)}
        label={t("image.artwork")}
        fallback={track && <Artwork art={trackArt({ ...track, artworkUrl: null })} />}
      />
      <div className="stack">
        <TitleField value={defaults?.title ?? track?.title} error={fields.title} />
        {ready && track?.publishedAt && <SlugField track={track} error={fields.slug} />}
        <GenreAndTags track={track} errors={fields} />
        <DescriptionField value={track?.description} error={fields.description} />
        <LicenseField value={defaults?.license ?? track?.license} error={fields.license} />
        <SharingFields visibility={visibility} downloadable={track?.downloadable} />
        {extra}
        <FormError>{error}</FormError>
        <div className="form-actions">
          <Button type="submit" variant="solid" size="lg" busy={busy}>
            {submitLabel}
          </Button>
          {cancelTo && (
            <Link to={cancelTo} className="btn btn-plain btn-lg">
              {t("common.cancel")}
            </Link>
          )}
        </div>
      </div>
    </form>
  );
}
