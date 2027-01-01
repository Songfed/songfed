import { Link, useLocation } from "react-router";

import { Empty } from "~/components/ui/empty";
import { t } from "~/lib/i18n";

const kinds: Record<number, "forbidden" | "missing" | "away"> = {
  403: "forbidden",
  404: "missing",
  503: "away",
};

export function ErrorPage({ status }: { status: number }) {
  const { pathname } = useLocation();
  const kind = kinds[status] ?? "broken";
  const title = t(`errorPage.${kind}.title`);
  const reloadCanHelp = status !== 404 && status !== 403;

  return (
    <div className="wrap">
      <title>{title}</title>
      <Empty
        page
        title={title}
        action={
          <div className="empty-actions">
            {reloadCanHelp && (
              <a className="btn btn-solid btn-md" href={pathname}>
                {t("errorPage.reload")}
              </a>
            )}
            <Link className="btn btn-plain btn-md" to="/">
              {t("errorPage.home")}
            </Link>
            {status === 404 && (
              <Link className="btn btn-plain btn-md" to="/search">
                {t("errorPage.search")}
              </Link>
            )}
          </div>
        }
      >
        {t(`errorPage.${kind}.text`)}
      </Empty>
    </div>
  );
}
