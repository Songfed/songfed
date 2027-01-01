import { Trash, UploadSimple } from "@phosphor-icons/react";
import { useState } from "react";
import { Link } from "react-router";

import { Button } from "~/components/ui/button";
import type { Track } from "~/lib/api/client";
import { t } from "~/lib/i18n";

import { DeleteTrack } from "./delete-track";

/** Nobody can hear the track, so there is nothing to like or share: only a way to start over. */
export function FailedTrackActions({ track }: { track: Track }) {
  const [deleting, setDeleting] = useState(false);

  return (
    <div className="actions">
      <Link to="/upload" className="btn btn-solid btn-sm">
        <UploadSimple weight="bold" />
        <span>{t("track.uploadAnother")}</span>
      </Link>
      <Button size="sm" variant="danger" icon={<Trash />} onClick={() => setDeleting(true)}>
        {t("common.delete")}
      </Button>
      <DeleteTrack track={track} open={deleting} onClose={() => setDeleting(false)} />
    </div>
  );
}
