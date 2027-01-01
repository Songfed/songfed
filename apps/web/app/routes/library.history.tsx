import { useState } from "react";
import { Link, useRevalidator } from "react-router";

import { TrackGrid } from "~/components/lists/track-grid";
import { Button } from "~/components/ui/button";
import { Dialog } from "~/components/ui/dialog";
import { Empty } from "~/components/ui/empty";
import { api, type HistoryItem, type Page, type Track } from "~/lib/api/client";
import { load } from "~/lib/api/server";
import { t } from "~/lib/i18n";
import { toast, toastError } from "~/lib/toast";

import type { Route } from "./+types/library.history";

const tracks = (p: Page<HistoryItem>): Page<Track> => ({
  items: p.items.map((h) => h.track),
  nextCursor: p.nextCursor,
});

export const loader = ({ request }: Route.LoaderArgs) =>
  load(request, async (a) => tracks(await a.getHistory()));

export default function History({ loaderData }: Route.ComponentProps) {
  const [ask, setAsk] = useState(false);
  const { revalidate } = useRevalidator();
  const clear = async () => {
    try {
      await api.clearHistory();
      setAsk(false);
      await revalidate();
      toast(t("library.cleared"));
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <>
      {loaderData.items.length > 0 && (
        <div className="list-tools">
          <Button size="sm" onClick={() => setAsk(true)}>
            {t("library.clear")}
          </Button>
        </div>
      )}
      <TrackGrid
        first={loaderData}
        source="/library"
        next={async (cursor) => tracks(await api.getHistory({ query: { cursor } }))}
        empty={
          <Empty
            title={t("library.empty")}
            action={
              <Link to="/" className="btn btn-solid btn-md">
                {t("library.find")}
              </Link>
            }
          >
            {t("library.emptyText")}
          </Empty>
        }
      />
      <Dialog open={ask} onClose={() => setAsk(false)} title={t("library.clearTitle")}>
        <p>{t("library.clearText")}</p>
        <div className="dialog-actions">
          <Button onClick={() => setAsk(false)}>{t("library.keep")}</Button>
          <Button variant="danger" onClick={clear}>
            {t("library.clear")}
          </Button>
        </div>
      </Dialog>
    </>
  );
}
