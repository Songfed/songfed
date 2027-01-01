import { FileText } from "@phosphor-icons/react";

import type { MenuItem } from "~/components/ui/menu";
import type { Instance } from "~/lib/api/client";
import { t } from "~/lib/i18n";

/** One row for both texts, because each page links to the other. */
export const privacyItem = (instance: Instance | undefined, pathname: string): MenuItem => ({
  label: t(instance?.hasTerms ? "nav.privacyAndTerms" : "nav.privacy"),
  icon: <FileText />,
  to: "/privacy",
  current: pathname === "/privacy" || pathname === "/terms",
});
