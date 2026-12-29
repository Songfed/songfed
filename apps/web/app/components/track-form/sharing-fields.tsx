import type { Visibility } from "~/lib/api/client";
import { t, type TextKey } from "~/lib/i18n";

const audiences: { value: Visibility; label: TextKey; hint: TextKey }[] = [
  {
    value: "public",
    label: "visibility.everyone",
    hint: "visibility.everyoneHint",
  },
  {
    value: "unlisted",
    label: "visibility.link",
    hint: "visibility.linkHint",
  },
  { value: "private", label: "visibility.onlyMe", hint: "visibility.onlyMeHint" },
];

/** Who can hear the track, and whether they can download it. */
export function SharingFields({
  visibility,
  downloadable,
}: {
  visibility: Visibility;
  downloadable?: boolean;
}) {
  return (
    <>
      <fieldset className="radios">
        <legend>{t("visibility.whoHears")}</legend>
        {audiences.map(({ value, label, hint }) => (
          <label key={value} className="check">
            <input
              type="radio"
              name="visibility"
              value={value}
              defaultChecked={visibility === value}
            />{" "}
            <span>
              {t(label)}
              <small>{t(hint)}</small>
            </span>
          </label>
        ))}
      </fieldset>
      <label className="check">
        <input type="checkbox" name="downloadable" defaultChecked={downloadable} />{" "}
        <span>{t("trackForm.download")}</span>
      </label>
    </>
  );
}
