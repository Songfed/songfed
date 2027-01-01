import { useRevalidator } from "react-router";

import { Button } from "~/components/ui/button";
import { Field, FormError } from "~/components/ui/field";
import { api, ApiError } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { useMe } from "~/lib/session";
import { toast } from "~/lib/toast";
import { useForm } from "~/lib/use-form";

import { type Role, roles } from "./roles";

const refuse = (message: string) =>
  new ApiError(400, "validation_failed", message, { username: message });

export function AddMember() {
  const me = useMe();
  const { revalidate } = useRevalidator();
  const { fields, error, busy, onSubmit } = useForm(async (f, form) => {
    const username = f("username").trim().replace(/^@/, "").toLowerCase();

    if (username === me?.username) {
      throw refuse(t("team.already"));
    }

    try {
      await api.adminSetRole({ params: { ref: username }, body: { role: f("role") as Role } });
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        throw refuse(t("team.nobody"));
      }

      throw err;
    }

    form.reset();
    await revalidate();
    toast(t("team.added", { username }));
  });

  return (
    <form className="stack" onSubmit={onSubmit}>
      <div className="row-2">
        <Field label={t("team.username")} error={fields.username} hint={t("team.usernameHint")}>
          {(p) => (
            <input
              {...p}
              name="username"
              type="text"
              required
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
            />
          )}
        </Field>
        <Field label={t("team.role")} error={fields.role}>
          {(p) => (
            <select {...p} name="role" defaultValue="moderator">
              {roles.map((r) => (
                <option key={r} value={r}>
                  {t(`team.roles.${r}`)}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <FormError>{error}</FormError>
      <div className="form-actions">
        <Button type="submit" variant="solid" busy={busy}>
          {t("team.add")}
        </Button>
      </div>
    </form>
  );
}
