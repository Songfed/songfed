import { type FormEvent, useState } from "react";

import { api } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { reasons } from "~/lib/report-reasons";
import { toast } from "~/lib/toast";

import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Field, FormError } from "./ui/field";

export function ReportDialog({
  target,
  title,
  open,
  onClose,
}: {
  target: { targetType: "user" | "track" | "comment"; targetId: string };
  title: string;
  open: boolean;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);

    setBusy(true);
    setError(undefined);

    try {
      await api.createReport({
        body: {
          ...target,
          reason: f.get("reason") as (typeof reasons)[number],
          details: String(f.get("details") ?? ""),
        },
      });
      toast(t("report.sent"));
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title={title}>
      <form onSubmit={submit} className="stack">
        <fieldset className="radios">
          <legend>{t("report.question")}</legend>
          {reasons.map((value) => (
            <label key={value} className="check">
              <input type="radio" name="reason" value={value} required />{" "}
              {t(`report.reason.${value}`)}
            </label>
          ))}
        </fieldset>
        <Field label={t("report.details")} hint={t("report.detailsHint")}>
          {(p) => <textarea {...p} name="details" rows={3} maxLength={2000} />}
        </Field>
        <FormError>{error}</FormError>
        <div className="dialog-actions">
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" variant="solid" busy={busy}>
            {t("report.send")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
