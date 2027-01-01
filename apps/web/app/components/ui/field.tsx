import { type ReactNode, useId } from "react";

import { cx } from "~/lib/cx";

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string;
  children: (p: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode;
}) {
  const id = useId();
  const note = error || hint ? `${id}-n` : undefined;

  return (
    <div className={cx("field", error && "has-error")}>
      <label htmlFor={id}>{label}</label>
      {children({ id, "aria-describedby": note, "aria-invalid": error ? true : undefined })}
      {note && (
        <p id={note} className={error ? "field-error" : "field-hint"}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

export const FormError = ({ children }: { children?: ReactNode }) =>
  children ? (
    <p role="alert" className="form-error">
      {children}
    </p>
  ) : null;
