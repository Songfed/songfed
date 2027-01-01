import { SpinnerGap } from "@phosphor-icons/react";

import { Button } from "~/components/ui/button";
import { t } from "~/lib/i18n";
import { useNearViewport } from "~/lib/use-pages";

export function More({
  pages,
  auto = true,
}: {
  pages: { hasMore: boolean; loading: boolean; failed: boolean; more: () => void };
  auto?: boolean;
}) {
  const ref = useNearViewport(pages.more, auto && pages.hasMore && !pages.failed && !pages.loading);

  if (!pages.hasMore) {
    return null;
  }

  return (
    <div ref={ref} className="more" aria-live="polite">
      {pages.loading ? (
        <SpinnerGap weight="bold" className="spin" aria-label={t("common.loadingMore")} />
      ) : (
        <Button onClick={pages.more}>
          {pages.failed ? t("common.tryAgain") : t("common.loadMore")}
        </Button>
      )}
    </div>
  );
}
