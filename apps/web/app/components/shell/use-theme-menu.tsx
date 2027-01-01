import { Desktop, Moon, Sun } from "@phosphor-icons/react";
import { type ReactNode, useState } from "react";

import type { MenuItem } from "~/components/ui/menu";
import { t } from "~/lib/i18n";
import { type Theme, useRoot } from "~/lib/session";
import { setTheme } from "~/lib/theme";

const themes: { value: Theme; icon: ReactNode }[] = [
  { value: "light", icon: <Sun weight="fill" /> },
  { value: "dark", icon: <Moon weight="fill" /> },
  { value: "system", icon: <Desktop weight="fill" /> },
];

/** The menu row that switches between light and dark, and the icon of the theme in use. */
export function useThemeMenu() {
  const root = useRoot();
  const [theme, setCurrent] = useState<Theme>(root?.theme ?? "system");
  const item: MenuItem = {
    label: t("nav.theme"),
    choices: themes.map(({ value, icon }) => ({
      label: t(`nav.${value}`),
      icon,
      checked: theme === value,
      onSelect: () => {
        setTheme(value);
        setCurrent(value);
      },
    })),
  };

  return { item, icon: themes.find(({ value }) => value === theme)!.icon };
}
