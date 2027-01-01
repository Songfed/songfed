import { Plus, X } from "@phosphor-icons/react";
import { useEffect, useState } from "react";

import { Button } from "~/components/ui/button";
import type { ProfileLink } from "~/lib/api/client";
import { t } from "~/lib/i18n";

const MOST = 8;

/** The links of a profile, as rows that can be added and removed. */
export function LinkRows({
  links,
  errors,
  onRows,
}: {
  links: ProfileLink[];
  errors: Record<string, string>;
  /** Adding or removing a row is a change too, though no field reports it. */
  onRows: () => void;
}) {
  const [saved] = useState(() => links.map((link, i) => ({ ...link, key: i })));
  const [rows, setRows] = useState(saved);

  useEffect(() => {
    if (rows !== saved) {
      onRows();
    }
  }, [rows, saved, onRows]);

  return (
    <fieldset className="link-rows">
      <legend>{t("settings.links.title")}</legend>
      {rows.map((row, i) => (
        <div key={row.key} className="link-row">
          <input
            name="linkLabel"
            type="text"
            defaultValue={row.label}
            placeholder={t("settings.links.label")}
            aria-label={t("settings.links.labelOf", { number: i + 1 })}
            maxLength={50}
          />
          <input
            name="linkUrl"
            type="text"
            inputMode="url"
            defaultValue={row.url}
            placeholder="example.com"
            aria-label={t("settings.links.addressOf", { number: i + 1 })}
            maxLength={500}
            autoCapitalize="none"
          />
          <button
            type="button"
            className="icon-btn"
            aria-label={t("settings.links.remove", { number: i + 1 })}
            onClick={() => setRows(rows.filter((r) => r !== row))}
          >
            <X weight="bold" />
          </button>
        </div>
      ))}
      {Object.entries(errors)
        .filter(([field]) => field.startsWith("links"))
        .map(([field, message]) => (
          <p key={field} className="field-error">
            {message}
          </p>
        ))}
      {rows.length < MOST && (
        <Button
          size="sm"
          icon={<Plus weight="bold" />}
          onClick={() => setRows([...rows, { key: Date.now(), label: "", url: "" }])}
        >
          {t("settings.links.add")}
        </Button>
      )}
    </fieldset>
  );
}

/** What the rows hold. An address without https:// gets it, and a link without a label its host. */
export function readLinks(form: HTMLFormElement): ProfileLink[] {
  const data = new FormData(form);
  const labels = data.getAll("linkLabel").map(String);

  return data.getAll("linkUrl").flatMap((value, i) => {
    const typed = String(value).trim();

    if (!typed) {
      return [];
    }

    const url = /^https?:\/\//i.test(typed) ? typed : `https://${typed}`;

    return [{ url, label: labels[i]?.trim() || new URL(url).hostname }];
  });
}
