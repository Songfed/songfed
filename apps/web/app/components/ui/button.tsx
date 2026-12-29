import type { ButtonHTMLAttributes, ReactNode } from "react";

import { cx } from "~/lib/cx";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "plain" | "solid" | "hot" | "danger" | "ghost";
  size?: "sm" | "md" | "lg";
  busy?: boolean;
  icon?: ReactNode;
};

export function Button({
  variant = "plain",
  size = "md",
  busy,
  icon,
  className,
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx("btn", `btn-${variant}`, `btn-${size}`, className)}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...rest}
    >
      {icon}
      {children !== undefined && children !== null && <span>{children}</span>}
    </button>
  );
}
