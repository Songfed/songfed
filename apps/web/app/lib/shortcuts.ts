import { useSyncExternalStore } from "react";

/** Letter keys can be turned off, because speech input and other tools send them too. */
const STORAGE = "single-keys";
let state = { open: false, single: true };
let loaded = false;
const server = state;
const listeners = new Set<() => void>();
const set = (patch: Partial<typeof state>) => {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
};

const load = () => {
  if (loaded) {
    return;
  }

  loaded = true;

  try {
    if (localStorage.getItem(STORAGE) === "off") {
      state = { ...state, single: false };
    }
  } catch {
    /* storage may be blocked */
  }
};

export const singleKeys = () => {
  load();

  return state.single;
};

export const openShortcuts = () => {
  load();
  set({ open: true });
};

export function setSingleKeys(on: boolean) {
  set({ single: on });

  try {
    if (on) {
      localStorage.removeItem(STORAGE);
    } else {
      localStorage.setItem(STORAGE, "off");
    }
  } catch {
    /* storage may be blocked */
  }
}

const close = () => set({ open: false });

export function useShortcuts() {
  const s = useSyncExternalStore(
    (fn) => {
      listeners.add(fn);

      return () => void listeners.delete(fn);
    },
    () => state,
    () => server,
  );

  return { ...s, close };
}
