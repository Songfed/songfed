/** A value that tells its listeners when it changes. Works with useSyncExternalStore. */
export class Observable<T extends object> {
  value: T;
  private listeners = new Set<() => void>();

  constructor(value: T) {
    this.value = value;
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);

    return () => void this.listeners.delete(fn);
  };

  set(patch: Partial<T>) {
    this.value = { ...this.value, ...patch };
    this.listeners.forEach((fn) => fn());
  }
}
