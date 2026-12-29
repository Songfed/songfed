import { type ReactNode, useRef } from "react";

import { MenuEntry } from "./menu-entry";
import type { MenuItem } from "./menu-types";
import { useMenu } from "./use-menu";

export type { MenuItem };

/** A popover menu. It lives in the top layer, so no scroll container can clip it. */
export function Menu({
  label,
  trigger,
  items,
  className,
  header,
}: {
  label: string;
  trigger: ReactNode;
  items: (MenuItem | null | false)[];
  className?: string;
  header?: ReactNode;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const { id, open, close, onBeforeToggle, onToggle, onKeyDown } = useMenu(button, popover);
  const shown = items.filter(Boolean) as MenuItem[];

  return (
    <>
      <button
        ref={button}
        type="button"
        className={className ?? "btn btn-plain btn-sm"}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        popoverTarget={id}
      >
        {trigger}
      </button>
      <div
        ref={popover}
        id={id}
        popover="auto"
        role="menu"
        aria-label={label}
        className="menu"
        onBeforeToggle={onBeforeToggle}
        onToggle={onToggle}
        onKeyDown={onKeyDown}
      >
        {header}
        {shown.map((item) => (
          <MenuEntry key={item.label} item={item} close={close} />
        ))}
      </div>
    </>
  );
}
