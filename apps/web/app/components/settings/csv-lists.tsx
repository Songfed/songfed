import { DownloadSimple } from "@phosphor-icons/react";
import { useState } from "react";

import { Button } from "~/components/ui/button";
import { Field, FormError } from "~/components/ui/field";
import { downloadText } from "~/lib/download";
import { toastError } from "~/lib/toast";
import { useForm } from "~/lib/use-form";

/** Saves a list as a file that Mastodon and others can read. */
export function CsvDownload({
  name,
  get,
  children,
}: {
  name: string;
  get: () => Promise<{ csv: string }>;
  children: string;
}) {
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);

    try {
      downloadText(name, (await get()).csv);
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button icon={<DownloadSimple weight="bold" />} busy={busy} onClick={save}>
      {children}
    </Button>
  );
}

/** Reads a list from a file, here or on another server. */
export function CsvUpload({
  label,
  hint,
  act,
  danger,
  send,
}: {
  label: string;
  hint: string;
  act: string;
  danger?: boolean;
  send: (csv: string) => Promise<unknown>;
}) {
  const { fields, error, busy, onSubmit } = useForm(async (_, form) => {
    const file = new FormData(form).get("csv");

    if (!(file instanceof File)) {
      return;
    }

    await send((await file.text()) || " ");
    form.reset();
  });

  return (
    <form className="stack" onSubmit={onSubmit}>
      <Field label={label} hint={hint} error={fields.csv}>
        {(p) => <input {...p} name="csv" type="file" accept=".csv,text/csv,text/plain" required />}
      </Field>
      <FormError>{error}</FormError>
      <div className="form-actions">
        <Button type="submit" variant={danger ? "danger" : "solid"} busy={busy}>
          {act}
        </Button>
      </div>
    </form>
  );
}

export const listName = (what: string, site: string) =>
  `${what}-${site.replace(/[^a-z0-9.-]/gi, "-")}.csv`;
