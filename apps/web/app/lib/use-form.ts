import { type FormEvent, useState } from "react";

import { ApiError } from "./api/client";

/** Shared submit handling: one busy flag, one form error, one message per field. */
export function useForm(
  submit: (f: (name: string) => string, form: HTMLFormElement) => Promise<unknown>,
) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [fields, setFields] = useState<Record<string, string>>({});
  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);

    setBusy(true);
    setError(undefined);
    setFields({});

    try {
      await submit((name) => String(data.get(name) ?? ""), form);
    } catch (err) {
      const f = err instanceof ApiError ? err.fields : {};

      setFields(f);
      // When every problem has its own field message, repeating it above the button adds nothing.
      setError(
        Object.keys(f).some((k) => form.elements.namedItem(k)) ? undefined : (err as Error).message,
      );
      const first = Object.keys(f)
        .map((k) => form.elements.namedItem(k))
        .find((el) => el instanceof HTMLElement);

      if (first instanceof HTMLElement) {
        first.focus();
      }
    } finally {
      setBusy(false);
    }
  };

  return { busy, error, fields, onSubmit };
}
