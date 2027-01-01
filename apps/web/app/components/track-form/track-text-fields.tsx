import { Field } from "~/components/ui/field";
import type { License, Track } from "~/lib/api/client";
import { licenseOptions } from "~/lib/format";
import { genres } from "~/lib/genres";
import { t } from "~/lib/i18n";
import { useRoot } from "~/lib/session";

export type FieldErrors = Record<string, string>;

export function TitleField({ value, error }: { value?: string; error?: string }) {
  return (
    <Field label={t("common.title")} error={error}>
      {(p) => (
        <input
          {...p}
          name="title"
          type="text"
          required
          maxLength={200}
          defaultValue={value}
          autoComplete="off"
        />
      )}
    </Field>
  );
}

/** The last part of the track's address. */
export function SlugField({ track, error }: { track: Track; error?: string }) {
  const host = useRoot()?.origin.replace(/^https?:\/\//, "");

  return (
    <Field
      label={t("trackForm.link")}
      error={error}
      hint={t("trackForm.linkHint", { address: `${host}${track.user.path}/` })}
    >
      {(p) => (
        <input
          {...p}
          name="slug"
          type="text"
          maxLength={120}
          defaultValue={track.slug}
          autoComplete="off"
        />
      )}
    </Field>
  );
}

export function GenreAndTags({ track, errors }: { track: Track | null; errors: FieldErrors }) {
  // The server names a single wrong tag "tags.0", "tags.1" and so on.
  const tagError = errors.tags ?? Object.entries(errors).find(([k]) => k.startsWith("tags."))?.[1];

  return (
    <>
      <div className="row-2">
        <Field label={t("trackForm.genre")} error={errors.genre}>
          {(p) => (
            <input
              {...p}
              name="genre"
              type="text"
              list="genres"
              maxLength={50}
              defaultValue={track?.genre ?? ""}
              autoComplete="off"
            />
          )}
        </Field>
        <Field label={t("track.tags")} error={tagError} hint={t("trackForm.tagsHint")}>
          {(p) => (
            <input
              {...p}
              name="tags"
              type="text"
              defaultValue={track?.tags.join(" ")}
              autoComplete="off"
              autoCapitalize="none"
            />
          )}
        </Field>
      </div>
      <datalist id="genres">
        {genres.map((g) => (
          <option key={g} value={g} />
        ))}
      </datalist>
    </>
  );
}

export function DescriptionField({ value, error }: { value?: string; error?: string }) {
  return (
    <Field label={t("common.description")} error={error}>
      {(p) => <textarea {...p} name="description" rows={5} maxLength={5000} defaultValue={value} />}
    </Field>
  );
}

export function LicenseField({ value, error }: { value?: License; error?: string }) {
  return (
    <Field label={t("trackForm.license")} error={error}>
      {(p) => (
        <select {...p} name="license" defaultValue={value}>
          {licenseOptions().map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}
