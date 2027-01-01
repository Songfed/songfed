const MAX_ENTRIES = 1000;

/**
 * Remembers answers for a short time, in this process only. Requests that come
 * while an answer is still being made wait for it instead of making it again.
 */
export class Cache {
  readonly #entries = new Map<string, { until: number; value: Promise<unknown> }>();

  get<T>(key: string, seconds: number, make: () => Promise<T>): Promise<T> {
    const known = this.#entries.get(key);

    if (known && Date.now() < known.until) {
      return known.value as Promise<T>;
    }

    const entry = { until: Date.now() + seconds * 1000, value: make() };

    this.#entries.delete(key); // so that the oldest stays first
    this.#entries.set(key, entry);
    const [oldest] = this.#entries.keys();

    if (this.#entries.size > MAX_ENTRIES && oldest !== undefined) {
      this.#entries.delete(oldest);
    }

    // The next request tries again instead of getting the same error.
    entry.value.catch(() => {
      if (this.#entries.get(key) === entry) {
        this.#entries.delete(key);
      }
    });

    return entry.value;
  }

  delete(key: string) {
    this.#entries.delete(key);
  }
}
