import { Keyboard } from "@phosphor-icons/react";

import type { MenuItem } from "~/components/ui/menu";
import { t } from "~/lib/i18n";
import { openShortcuts } from "~/lib/shortcuts";

export const shortcutsItem = (): MenuItem => ({
  label: t("nav.shortcuts"),
  icon: <Keyboard />,
  className: "mouse-only",
  onSelect: openShortcuts,
});
