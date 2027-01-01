import type { PlayerState } from "./types";

const KEY = "player";
/** How much of a long queue is kept around the current track. */
const KEEP_BEFORE = 20;
const KEEP_AFTER = 80;

type Kept = "queue" | "index" | "source" | "volume" | "muted" | "repeat" | "shuffle";
type SavedSession = Pick<PlayerState, Kept> & {
  /** Changes when the shape does, so old entries are left alone. */
  v: 1;
  /** Where the track stopped, in seconds. */
  at?: number;
};

export function saveSession(state: PlayerState, at: number) {
  const { queue, index, source, volume, muted, repeat, shuffle } = state;
  const from = Math.max(0, index - KEEP_BEFORE);
  const session: SavedSession = {
    v: 1,
    queue: queue.slice(from, index + KEEP_AFTER),
    index: index - from,
    source,
    volume,
    muted,
    repeat,
    shuffle,
    at,
  };

  try {
    localStorage.setItem(KEY, JSON.stringify(session));
  } catch {
    /* storage may be blocked or full */
  }
}

/** Null when there is nothing to bring back, or the entry is damaged. */
export function readSession(): { state: Pick<PlayerState, Kept>; at: number } | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as SavedSession | null;

    if (saved?.v !== 1 || !Array.isArray(saved.queue)) {
      return null;
    }

    const { queue, index, source, volume, muted, repeat, shuffle, at = 0 } = saved;

    return { state: { queue, index, source, volume, muted, repeat, shuffle }, at };
  } catch {
    return null;
  }
}

export function clearSession() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* storage may be blocked */
  }
}
