import type { ReactNode } from "react";
import { Link } from "react-router";

import { t } from "~/lib/i18n";

export function SideBlock({
  title,
  to,
  more = t("common.viewAll"),
  icon,
  children,
}: {
  title: string;
  to?: string;
  more?: string;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="side-block">
      <header>
        <h2>
          {icon}
          {title}
        </h2>
        {to && <Link to={to}>{more}</Link>}
      </header>
      {children}
    </section>
  );
}
