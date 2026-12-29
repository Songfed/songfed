import { LockSimple } from "@phosphor-icons/react";

import type { Track } from "~/lib/api/client";
import { t } from "~/lib/i18n";

export const PrivacyBadge = ({ value }: { value: Track["visibility"] }) =>
  value === "public" ? null : (
    <span className="badge">
      <LockSimple weight="fill" aria-hidden="true" />
      {t(`visibility.${value}`)}
    </span>
  );
