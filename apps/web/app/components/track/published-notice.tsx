import { CheckCircle, Copy, ImageSquare, X } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";

import { Button } from "~/components/ui/button";
import type { Track } from "~/lib/api/client";
import { useShare } from "~/lib/copy";
import { t } from "~/lib/i18n";

/** Said once, right after publishing. */
export function PublishedNotice({ track }: { track: Track }) {
  const { state } = useLocation();
  const [show, setShow] = useState(() => !!(state as { published?: boolean } | null)?.published);
  const { copy } = useShare();

  // Forgotten straight away, so a reload or the back button doesn't say it again.
  useEffect(() => {
    if (show) {
      history.replaceState({ ...history.state, usr: null }, "");
    }
  }, [show]);

  if (!show || track.state === "failed") {
    return null;
  }

  const isPublic = track.visibility === "public" && (track.state === "ready" ? "live" : "soon");
  const news = isPublic || (track.visibility === "private" ? "private" : "unlisted");

  return (
    <div className="published" role="status">
      <CheckCircle weight="fill" aria-hidden="true" />
      <p>
        <b>{t(`published.${news}.title`)}</b> {t(`published.${news}.text`)}
      </p>
      <div className="form-actions">
        {track.visibility !== "private" && (
          <Button size="sm" icon={<Copy />} onClick={() => copy(track.path)}>
            {t("common.copyLink")}
          </Button>
        )}
        {!track.artworkUrl && (
          <Link className="btn btn-plain btn-sm" to={`${track.path}/edit`}>
            <ImageSquare />
            <span>{t("track.addArtwork")}</span>
          </Link>
        )}
      </div>
      <button
        type="button"
        className="icon-btn"
        aria-label={t("common.dismiss")}
        onClick={() => setShow(false)}
      >
        <X weight="bold" />
      </button>
    </div>
  );
}
