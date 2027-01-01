import { describe, expect, it } from "vitest";

import { Cache } from "../src/lib/cache.ts";
import { RateLimiter } from "../src/lib/rate-limit.ts";
import { semaphore } from "../src/lib/semaphore.ts";
import { sleep } from "./harness.ts";

describe("shared answers", () => {
  it("makes one for everyone who asks at once, and again when the time is up", async () => {
    const cache = new Cache();
    let made = 0;
    const ask = () => cache.get("k", 0.05, async () => ++made);

    expect(await Promise.all([ask(), ask(), ask()])).toEqual([1, 1, 1]);
    await sleep(80);
    expect(await ask()).toBe(2);
    cache.delete("k");
    expect(await ask()).toBe(3);
  });
  it("doesn't keep errors, or more than a thousand answers", async () => {
    const cache = new Cache();

    await expect(cache.get("k", 60, () => Promise.reject(new Error("no")))).rejects.toThrow("no");
    expect(await cache.get("k", 60, async () => "yes")).toBe("yes");

    for (let i = 0; i < 1000; i++) {
      await cache.get(`other${i}`, 60, async () => i);
    }

    expect(await cache.get("k", 60, async () => "forgotten")).toBe("forgotten");
  });
});

describe("taking turns", () => {
  it("never runs more than allowed, and goes on after an error", async () => {
    const inTurn = semaphore(2);
    let running = 0;
    let most = 0;
    const task = (fails: boolean) =>
      inTurn(async () => {
        most = Math.max(most, ++running);
        await sleep(5);
        running--;

        if (fails) {
          throw new Error("failed");
        }
      });
    const results = await Promise.allSettled([0, 1, 2, 3, 4, 5].map((i) => task(i % 2 === 0)));

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    expect(most).toBe(2);
  });
});

describe("request limits", () => {
  it("stay fast with many visitors", () => {
    const limiter = new RateLimiter(true);
    const start = performance.now();

    for (let i = 0; i < 200_000; i++) {
      limiter.take(`visitor:${i}`, 5, 60, i);
    }

    expect(performance.now() - start).toBeLessThan(5000);
  });
});
