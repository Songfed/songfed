import { useNavigation } from "react-router";

import { cx } from "~/lib/cx";
import { t } from "~/lib/i18n";

export function Progress() {
  const busy = useNavigation().state === "loading";

  return (
    <div
      className={cx("nav-progress", busy && "is-busy")}
      role="progressbar"
      aria-label={t("nav.loading")}
      aria-hidden={!busy}
    />
  );
}
