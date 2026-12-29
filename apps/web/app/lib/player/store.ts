import { useSyncExternalStore } from "react";

import { Player } from "./player";
import { emptyPlayer, type PlayerState, type Status, type TimeState, zeroTime } from "./types";

/** The one player of the visit. It plays on while pages change. */
export const player = new Player();

export function usePlayer<T>(select: (s: PlayerState) => T): T {
  return useSyncExternalStore(
    player.subscribe,
    () => select(player.state),
    () => select(emptyPlayer),
  );
}

export function usePlayerTime<T>(select: (t: TimeState) => T): T {
  return useSyncExternalStore(
    player.subscribeTime,
    () => select(player.time),
    () => select(zeroTime),
  );
}

/** "playing", "paused" and so on for one track, or null when it is not the current one. */
export const useTrackStatus = (id: string): Status | null =>
  usePlayer((s) => (s.queue[s.index]?.id === id ? s.status : null));
