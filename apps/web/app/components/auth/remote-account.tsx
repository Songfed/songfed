import { Button } from "~/components/ui/button";
import { Field, FormError } from "~/components/ui/field";
import { api } from "~/lib/api/client";
import { t } from "~/lib/i18n";
import { useForm } from "~/lib/use-form";

/** For people whose account is on another server: opens the same person or track there. */
export function RemoteAccount({ address }: { address: string }) {
  const { fields, error, busy, onSubmit } = useForm(async (value) => {
    const { template } = await api.findRemoteAccount({ query: { account: value("account") } });

    window.location.assign(template.replace("{uri}", encodeURIComponent(address)));
  });

  return (
    <form className="stack elsewhere" onSubmit={onSubmit}>
      <h2>{t("auth.elsewhere.title")}</h2>
      <Field
        label={t("auth.elsewhere.account")}
        hint={t("auth.elsewhere.hint")}
        error={fields.account}
      >
        {(p) => (
          <input
            {...p}
            name="account"
            type="text"
            inputMode="email"
            required
            placeholder="@name@example.social"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
        )}
      </Field>
      <FormError>{error}</FormError>
      <Button type="submit" size="lg" busy={busy}>
        {t("auth.elsewhere.act")}
      </Button>
    </form>
  );
}
