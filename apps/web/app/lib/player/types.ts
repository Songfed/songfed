import type { Track } from "../api/client";

export type Repeat = "off" | "all" | "one";
export type Status = "idle" | "loading" | "playing" | "paused" | "error";

export interface PlayerState {
  queue: Track[];
  index: number;
  /** Where the queue came from, so a page can tell whether it is the one playing. */
  source: string | null;
  status: Status;
  volume: number;
  muted: boolean;
  repeat: Repeat;
  shuffle: boolean;
  error: string | null;
}

export interface TimeState {
  current: number;
  duration: number;
  buffered: number;
}

export const emptyPlayer: PlayerState = {
  queue: [],
  index: -1,
  source: null,
  status: "idle",
  volume: 0.8,
  muted: false,
  repeat: "off",
  shuffle: false,
  error: null,
};

export const zeroTime: TimeState = { current: 0, duration: 0, buffered: 0 };
