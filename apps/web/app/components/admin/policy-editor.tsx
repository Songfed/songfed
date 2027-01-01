import { useState } from "react";
import { Link, useRevalidator } from "react-router";

import { SaveForm } from "~/components/settings/save-form";
import { Confirm } from "~/components/ui/confirm";
import { Field } from "~/components/ui/field";
import { Rich } from "~/components/ui/rich";
import { api, type EditablePolicy } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { useInstance } from "~/lib/session";
import { toast, toastError } from "~/lib/toast";

import { PolicyState } from "./policy-state";

/** Where an admin writes the privacy policy or the terms, starting from the standard text. */
export function PolicyEditor({ policy }: { policy: EditablePolicy }) {
  const { kind, text, updatedAt } = policy;
  const { contactEmail } = useInstance()!;
  const [seen, setSeen] = useState({ updatedAt, round: 0 });
  const draft = kind === "terms" && !updatedAt;

  // A new round makes a new form, so that it shows the standard text after the own one was removed.
  if (seen.updatedAt !== updatedAt) {
    setSeen({ updatedAt, round: seen.round + (updatedAt ? 0 : 1) });
  }

  return (
    <section className="policy-settings">
      <PolicyState policy={policy} />
      <p className="note">{t("policy.check")}</p>
      {!contactEmail && (
        <p className="prose-links">
          <Rich
            text="policy.noContact"
            tags={{ general: (label) => <Link to="/admin">{label}</Link> }}
          />
        </p>
      )}
      <SaveForm
        key={seen.round}
        action={draft ? t("policy.publish") : undefined}
        save={(f) => api.adminSetPolicy({ params: { kind }, body: { text: f("text") } })}
      >
        {(errors) => (
          <Field label={t(`policy.${kind}`)} error={errors.text} hint={t("policy.hint")}>
            {(p) => (
              <textarea
                {...p}
                name="text"
                rows={22}
                required
                maxLength={100_000}
                defaultValue={text}
              />
            )}
          </Field>
        )}
      </SaveForm>
      {updatedAt && <RemoveText kind={kind} />}
    </section>
  );
}

function RemoveText({ kind }: { kind: EditablePolicy["kind"] }) {
  const { revalidate } = useRevalidator();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    setBusy(true);

    try {
      await api.adminDeletePolicy({ params: { kind } });
      await revalidate();
      toast(t(`policy.resetDone.${kind}`));
    } catch (err) {
      toastError(err);
      setBusy(false);
      setOpen(false);
    }
  };

  return (
    <>
      <button type="button" className="text-btn" onClick={() => setOpen(true)}>
        {t(`policy.reset.${kind}`)}
      </button>
      <Confirm
        open={open}
        onClose={() => setOpen(false)}
        title={t(`policy.resetTitle.${kind}`)}
        keep={t(`policy.keep.${kind}`)}
        act={t(`policy.reset.${kind}`)}
        busy={busy}
        onConfirm={() => void remove()}
      >
        {t(`policy.resetText.${kind}`)}
      </Confirm>
    </>
  );
}
