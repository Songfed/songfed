import { NavLink } from "react-router";

/** Links between the pages of one group of settings. The first page has the group's own address. */
export const SettingsTabs = ({
  label,
  pages,
}: {
  label: string;
  pages: Record<string, string>;
}) => (
  <nav className="tabs" aria-label={label}>
    {Object.entries(pages).map(([to, name], i) => (
      <NavLink key={to} to={to} end={i === 0}>
        {name}
      </NavLink>
    ))}
  </nav>
);
