import { Link } from "react-router";

import { cx } from "~/lib/cx";

import type { MenuItem, MenuSwitchItem } from "./menu-types";

export function MenuEntry({ item, close }: { item: MenuItem; close: () => void }) {
  if ("choices" in item) {
    return <SwitchEntry item={item} />;
  }

  const shared = {
    role: "menuitem",
    tabIndex: -1,
    className: cx("menu-item", item.danger && "is-danger", item.line && "has-line", item.className),
  };
  const content = (
    <>
      {item.icon}
      <span>{item.label}</span>
    </>
  );

  if ("href" in item) {
    return (
      <a {...shared} href={item.href} target="_blank" rel="noopener noreferrer" onClick={close}>
        {content}
      </a>
    );
  }

  if (item.to !== undefined) {
    return (
      <Link
        {...shared}
        aria-current={item.current ? "page" : undefined}
        to={item.to}
        onClick={close}
      >
        {content}
      </Link>
    );
  }

  return (
    <button
      {...shared}
      type="button"
      onClick={() => {
        close();
        item.onSelect();
      }}
    >
      {content}
    </button>
  );
}

function SwitchEntry({ item }: { item: MenuSwitchItem }) {
  return (
    <div
      role="group"
      aria-label={item.label}
      className={cx("menu-switch", item.line && "has-line")}
    >
      <span aria-hidden="true">{item.label}</span>
      <div className="switch">
        {item.choices.map((choice) => (
          <button
            key={choice.label}
            type="button"
            role="menuitemradio"
            aria-checked={choice.checked}
            aria-label={choice.label}
            title={choice.label}
            tabIndex={-1}
            onClick={choice.onSelect}
          >
            {choice.icon}
          </button>
        ))}
      </div>
    </div>
  );
}
