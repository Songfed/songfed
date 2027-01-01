import type { ReactNode } from "react";

import { Rich } from "~/components/ui/rich";
import { t } from "~/lib/i18n";
import { useInstance } from "~/lib/session";

/** In a new tab, so that a form that is half filled in stays. */
const page = (to: string) => (label: ReactNode) => (
  <a href={to} target="_blank" rel="noopener">
    {label}
  </a>
);

/** What someone agrees to by signing up. Without terms there is only something to read. */
export function Agreement({ error }: { error?: string }) {
  const instance = useInstance()!;
  const tags = { terms: page("/terms"), privacy: page("/privacy") };

  if (!instance.hasTerms) {
    return (
      <p className="note">
        <Rich text="auth.privacy" values={{ site: instance.name }} tags={tags} />
      </p>
    );
  }

  return (
    <div className="agreement">
      <label className="check">
        <input
          type="checkbox"
          name="acceptTerms"
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "agreement-error" : undefined}
        />{" "}
        <span>
          <Rich text="auth.agree" tags={tags} />
        </span>
      </label>
      {error && (
        <p id="agreement-error" className="field-error">
          {t("errors.acceptTerms")}
        </p>
      )}
    </div>
  );
}
