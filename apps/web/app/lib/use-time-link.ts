import { useEffect } from "react";
import { useLocation } from "react-router";

import type { Track } from "./api/client";
import { seconds } from "./format";
import { player } from "./player/store";

/** The second a link such as /@mara/stairwell-hymn#t=72 points to, or null. */
export function linkedSecond(hash: string): number | null {
  const time = /^#t=(\d{1,6})$/.exec(hash)?.[1];

  return time === undefined ? null : Number(time);
}

/** Opens the track at the moment in the link. Comments carry such links to other servers. */
export function useTimeLink(track: Track, list: Track[]) {
  // The key also changes when the same link is pressed again.
  const { hash, key } = useLocation();

  useEffect(() => {
    const at = linkedSecond(hash);

    if (at === null || track.state !== "ready" || at >= seconds(track)) {
      return;
    }

    player.cue(track, list, track.path, at);
    // Only a new link moves the player, not new data for the same page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hash, key, track.id, track.state]);
}
