import { useRevalidator } from "react-router";

import { Button } from "~/components/ui/button";
import { Field, FormError } from "~/components/ui/field";
import { LeaveGuard } from "~/components/ui/leave-guard";
import { api, type Me } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { useInstance } from "~/lib/session";
import { toast } from "~/lib/toast";
import { useDirty } from "~/lib/use-dirty";
import { useForm } from "~/lib/use-form";

import { LinkBackCode } from "./link-back-code";
import { LinkRows, readLinks } from "./link-rows";

export function ProfileForm({ me }: { me: Me }) {
  const { domain } = useInstance()!;
  const { revalidate } = useRevalidator();
  const edits = useDirty();
  const { fields, error, busy, onSubmit } = useForm(async (f, form) => {
    await api.updateMe({
      body: {
        displayName: f("displayName"),
        bio: f("bio"),
        location: f("location").trim() || null,
        links: readLinks(form),
      },
    });
    edits.settle();
    await revalidate();
    toast(t("settings.profile.saved"));
  });

  return (
    <form ref={edits.ref} className="stack" onSubmit={onSubmit} onChange={edits.check}>
      <Field
        label={t("settings.profile.displayName")}
        error={fields.displayName}
        hint={t("settings.profile.handleHint", { handle: `@${me.username}@${domain}` })}
      >
        {(p) => (
          <input
            {...p}
            name="displayName"
            type="text"
            maxLength={50}
            defaultValue={me.displayName}
            autoComplete="nickname"
          />
        )}
      </Field>
      <Field label={t("settings.profile.location")} error={fields.location}>
        {(p) => (
          <input
            {...p}
            name="location"
            type="text"
            maxLength={100}
            defaultValue={me.location ?? ""}
            autoComplete="off"
          />
        )}
      </Field>
      <Field label={t("settings.profile.bio")} error={fields.bio}>
        {(p) => <textarea {...p} name="bio" rows={5} maxLength={1000} defaultValue={me.bio} />}
      </Field>
      <LinkRows links={me.links} errors={fields} onRows={edits.check} />
      {me.links.length > 0 && <LinkBackCode path={me.path} />}
      <FormError>{error}</FormError>
      <div className="form-actions">
        <Button type="submit" variant="solid" busy={busy}>
          {t("settings.profile.save")}
        </Button>
      </div>
      <LeaveGuard leaving={() => edits.dirty}>{t("settings.unsaved")}</LeaveGuard>
    </form>
  );
}
