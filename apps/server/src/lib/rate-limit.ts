import { t } from "@app/i18n/node";

import { AppError } from "./errors.ts";

const MAX_BUCKETS = 50_000;

type Bucket = { tokens: number; at: number };

/** Token buckets in memory. Each process counts on its own. */
export class RateLimiter {
  readonly #buckets = new Map<string, Bucket>();
  readonly #enabled: boolean;
  constructor(enabled: boolean) {
    this.#enabled = enabled;
  }

  /** Allows `max` uses of `key` per `seconds`, refilled evenly. Throws when used up. */
  take(key: string, max: number, seconds: number, now = Date.now()) {
    if (!this.#enabled) {
      return;
    }

    if (this.#buckets.size > MAX_BUCKETS) {
      this.#prune(now);
    }

    const perMs = max / (seconds * 1000);
    const bucket = this.#buckets.get(key) ?? { tokens: max, at: now };
    const tokens = Math.min(max, bucket.tokens + (now - bucket.at) * perMs);

    if (tokens < 1) {
      const wait = Math.ceil((1 - tokens) / perMs / 1000);

      throw new AppError("rate_limited", t("errors.tooManyAttempts"), {
        headers: { "retry-after": String(wait) },
      });
    }

    this.#buckets.delete(key);
    this.#buckets.set(key, { tokens: tokens - 1, at: now });
  }

  /** Oldest first. Makes room for more than one, or every new visitor would start this again. */
  #prune(now: number) {
    for (const [key, bucket] of this.#buckets) {
      if (now - bucket.at <= 3_600_000 && this.#buckets.size <= MAX_BUCKETS * 0.9) {
        break;
      }

      this.#buckets.delete(key);
    }
  }
}
