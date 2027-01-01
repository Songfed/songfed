import type { ReactNode } from "react";
import { useRevalidator } from "react-router";

import { Button } from "~/components/ui/button";
import { FormError } from "~/components/ui/field";
import { LeaveGuard } from "~/components/ui/leave-guard";
import { t } from "~/lib/i18n";
import { toast } from "~/lib/toast";
import { useDirty } from "~/lib/use-dirty";
import { useForm } from "~/lib/use-form";

/** A form with one Save button that says when it is saved, and asks before changes are lost. */
export function SaveForm({
  save,
  action,
  children,
}: {
  save: (value: (name: string) => string) => Promise<unknown>;
  /** What the button says instead of "Save". */
  action?: string;
  children: (errors: Record<string, string>) => ReactNode;
}) {
  const { revalidate } = useRevalidator();
  const edits = useDirty();
  const { fields, error, busy, onSubmit } = useForm(async (value) => {
    await save(value);
    edits.settle();
    await revalidate();
    toast(t("settings.saved"));
  });

  return (
    <form ref={edits.ref} className="stack" onSubmit={onSubmit} onChange={edits.check}>
      {children(fields)}
      <FormError>{error}</FormError>
      <div className="form-actions">
        <Button type="submit" variant="solid" busy={busy}>
          {action ?? t("settings.save")}
        </Button>
      </div>
      <LeaveGuard leaving={() => edits.dirty}>{t("settings.unsaved")}</LeaveGuard>
    </form>
  );
}
