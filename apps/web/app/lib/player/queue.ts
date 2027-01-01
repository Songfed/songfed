import type { Track } from "../api/client";
import type { PlayerState } from "./types";

type Position = Pick<PlayerState, "queue" | "index">;

/** The list as a queue: only what can be played, and always the chosen track. */
export function queueFrom(list: Track[], chosen: Track): Position {
  const queue = list.filter((t) => t.state === "ready" || t.id === chosen.id);
  const index = queue.findIndex((t) => t.id === chosen.id);

  return index < 0 ? { queue: [chosen], index: 0 } : { queue, index };
}

/** The place one step on or back, or null when the queue ends there. */
export function stepIndex(
  { queue, index, shuffle, repeat }: PlayerState,
  direction: 1 | -1,
): number | null {
  if (!queue.length) {
    return null;
  }

  if (shuffle && queue.length > 1) {
    return randomOther(queue.length, index);
  }

  const to = index + direction;

  if (to >= 0 && to < queue.length) {
    return to;
  }

  return repeat === "all" ? (to + queue.length) % queue.length : null;
}

function randomOther(length: number, current: number) {
  let to: number;

  do {
    to = Math.floor(Math.random() * length);
  } while (to === current);

  return to;
}

/** The tracks that can be played and are not already waiting in the queue. */
export function notWaiting({ queue, index }: Position, tracks: Track[]) {
  const waiting = new Set(queue.slice(Math.max(0, index)).map((t) => t.id));

  return tracks.filter((t) => t.state === "ready" && !waiting.has(t.id));
}

export const insertAfterCurrent = ({ queue, index }: Position, track: Track) => [
  ...queue.slice(0, index + 1),
  track,
  ...queue.slice(index + 1),
];

export const without = ({ queue, index }: Position, removed: number): Position => ({
  queue: queue.filter((_, i) => i !== removed),
  index: removed < index ? index - 1 : index,
});
