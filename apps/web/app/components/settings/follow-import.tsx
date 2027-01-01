import { useEffect, useState } from "react";

import { api, type FollowImport as Progress } from "~/lib/api/client";
import { t } from "~/lib/i18n";

import { CsvUpload } from "./csv-lists";

const ASK_AGAIN_MS = 4000;

/** Takes a list of accounts to follow, and shows how far the server is with it. */
export function FollowImport({ first }: { first: Progress }) {
  const [progress, setProgress] = useState(first);
  const { waiting, failed } = progress;

  useEffect(() => {
    if (waiting === 0) {
      return;
    }

    const timer = setInterval(() => {
      // When asking fails, the next time may work.
      api.getFollowImport().then(setProgress, () => {});
    }, ASK_AGAIN_MS);

    return () => clearInterval(timer);
  }, [waiting]);
  const [started, setStarted] = useState(false);
  const state = waiting > 0 ? t("settings.lists.waiting", { count: waiting }) : null;

  return (
    <>
      <CsvUpload
        label={t("settings.lists.file")}
        hint={t("settings.lists.fileHint")}
        act={t("settings.lists.import")}
        send={async (csv) => {
          setProgress(await api.importFollows({ body: { csv } }));
          setStarted(true);
        }}
      />
      <p className="note import-state" role="status">
        {state ?? (started && t("settings.lists.done"))}
      </p>
      {failed.length > 0 && (
        <details className="failed-accounts">
          <summary>{t("settings.lists.failed", { count: failed.length })}</summary>
          <ul>
            {failed.map((handle) => (
              <li key={handle}>@{handle}</li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
