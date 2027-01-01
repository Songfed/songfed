import type { ReactNode } from "react";

/** `page` when it is all the page says, so it carries the page heading. */
export function Empty({
  title,
  children,
  action,
  page,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  page?: boolean;
}) {
  const H = page ? "h1" : "h2";

  return (
    <div className="empty">
      <H>{title}</H>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}
