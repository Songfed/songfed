import type { ReactNode } from "react";

export interface MenuChoice {
  label: string;
  icon: ReactNode;
  checked: boolean;
  onSelect: () => void;
}

interface MenuItemBase {
  label: string;
  icon?: ReactNode;
  danger?: boolean;
  className?: string;
  /** The page the visitor is on. */
  current?: boolean;
  /** Starts a new part of the menu, with a line above. */
  line?: boolean;
}

/** A page of this app. */
interface MenuPage {
  to: string;
  onSelect?: undefined;
}

/** A page somewhere else, opened in a new tab. */
interface MenuOutsideLink {
  href: string;
  onSelect?: undefined;
  to?: undefined;
}

interface MenuAction {
  onSelect: () => void;
  to?: undefined;
}

/** One row with a switch. It leaves the menu open. */
interface MenuSwitch {
  choices: MenuChoice[];
  onSelect?: undefined;
  to?: undefined;
}

export type MenuItem = MenuItemBase & (MenuPage | MenuOutsideLink | MenuAction | MenuSwitch);
export type MenuSwitchItem = MenuItemBase & MenuSwitch;
