import { useEffect } from "react";
import { useRevalidator } from "react-router";

import { api, type Track } from "~/lib/api/client";

const CHECK_MS = 2500;

/** The owner lands on the page right after uploading; loads it again once the audio is ready. */
export function useProcessing(track: Track) {
  const { revalidate } = useRevalidator();

  useEffect(() => {
    if (track.state !== "processing") {
      return;
    }

    const timer = setInterval(async () => {
      try {
        const { state } = await api.getTrack({ params: { id: track.id } });

        if (state !== "processing") {
          void revalidate();
        }
      } catch {
        /* try again next time */
      }
    }, CHECK_MS);

    return () => clearInterval(timer);
  }, [track.id, track.state, revalidate]);
}
