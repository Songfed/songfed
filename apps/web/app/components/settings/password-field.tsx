import { Field } from "~/components/ui/field";
import { t } from "~/lib/i18n";

/** Asks for the password someone has now. */
export const CurrentPassword = ({
  name,
  label = t("settings.password.current"),
  error,
}: {
  name: string;
  label?: string;
  error?: string;
}) => (
  <Field label={label} error={error}>
    {(p) => <input {...p} name={name} type="password" required autoComplete="current-password" />}
  </Field>
);
