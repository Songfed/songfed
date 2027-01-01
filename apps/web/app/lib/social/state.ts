import { useSyncExternalStore } from "react";

import type { FollowState } from "../api/client";

/**
 * Likes, reposts and follows change in one place and show in many (a feed row, the
 * player bar, a sidebar). Local changes win over whatever a loader returned earlier.
 */
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);

  return () => void listeners.delete(fn);
};

const emit = () => listeners.forEach((fn) => fn());

class LocalChanges<T> {
  private values = new Map<string, T>();
  get = (key: string) => this.values.get(key);
  /** Undefined takes the local change away again. */
  set(key: string, value: T | undefined) {
    if (value === undefined) {
      this.values.delete(key);
    } else {
      this.values.set(key, value);
    }

    emit();
  }
  clear() {
    this.values.clear();
  }
}

/** Likes and reposts, by a key such as "like:<id>". */
export const flags = new LocalChanges<boolean>();
/** Follows, by the handle of the account. */
export const follows = new LocalChanges<FollowState>();

export function useLocalChange<T>(changes: LocalChanges<T>, key: string): T | undefined {
  return useSyncExternalStore(
    subscribe,
    () => changes.get(key),
    () => undefined,
  );
}

let successfulFollows = 0;

export const countFollow = () => {
  successfulFollows++;
  emit();
};

/** Goes up each time a follow succeeds, for pages that depend on who you follow. */
export const useFollowed = () =>
  useSyncExternalStore(
    subscribe,
    () => successfulFollows,
    () => 0,
  );

export const resetSocial = () => {
  flags.clear();
  follows.clear();
  emit();
};
