import { useEffect, useState } from "react";

import type { Track } from "~/lib/api/client";
import { player, usePlayerTime, useTrackStatus } from "~/lib/player/store";

/** Seconds a picked moment stays the one meant while the track plays on. */
const FRESH = 5;

/**
 * The second of the track that a new comment belongs to.
 * It follows the playing track, holds still while someone writes, and can be taken off.
 */
export function useCommentMoment({
  track,
  picked,
  pick,
  isReply,
  hasText,
}: {
  track: Track;
  /** The moment chosen on the waveform. */
  picked: number | null;
  pick?: (at: number | null) => void;
  isReply: boolean;
  hasText: boolean;
}) {
  const active = useTrackStatus(track.id) !== null;
  const now = usePlayerTime((t) => (active && !isReply ? Math.floor(t.current) : 0));
  const [writing, setWriting] = useState(false);
  /** Set when the writer took the moment off, until they pick another. */
  const [timeless, setTimeless] = useState(false);

  useEffect(() => {
    if (picked !== null) {
      setTimeless(false);
    }
  }, [picked]);

  // A moment picked on the waveform holds while it is fresh, and from when writing starts.
  const pinned =
    picked !== null && (writing || hasText || !active || Math.abs(now - picked) <= FRESH);
  const playing = active && now > 0 ? now : null;
  const moment = pinned ? picked : playing;
  const time = isReply || timeless ? null : moment;

  /** Pin the moment when writing starts, so a long comment still lands where it was meant. */
  const startWriting = () => {
    setWriting(true);

    if (isReply || hasText || timeless || !active) {
      return;
    }

    const here = player.time.current;

    if (here > 0 && (picked === null || Math.abs(here - picked) > FRESH)) {
      pick?.(here);
    }
  };

  return {
    time,
    pinned,
    startWriting,
    stopWriting: () => setWriting(false),
    unpin: () => {
      setTimeless(true);
      pick?.(null);
    },
    /** After a comment is sent, the next one follows the track again. */
    restart: () => {
      setTimeless(false);
      pick?.(null);
    },
  };
}
