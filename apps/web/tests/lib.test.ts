import { afterEach, describe, expect, it, vi } from "vitest";

import { api, ApiError, createApi, endpointUrl, toApiError } from "~/lib/api/client";
import { ago, bytes, clock, count, licenseUrl, safeUrl, spoken } from "~/lib/format";
import { safeNext } from "~/lib/next";
import { resample } from "~/lib/peaks";
import { linkedSecond } from "~/lib/use-time-link";

import { looksRemote } from "../app/lib/looks-remote.ts";
import { parseTags } from "../app/lib/parse-tags.ts";

describe("format", () => {
  it("writes durations", () => {
    expect([0, 75, 3671, Number.NaN, -4].map(clock)).toEqual([
      "0:00",
      "1:15",
      "1:01:11",
      "0:00",
      "0:00",
    ]);
    expect([0, 1, 61, 120].map(spoken)).toEqual([
      "0 seconds",
      "1 second",
      "1 minute 1 second",
      "2 minutes",
    ]);
  });
  it("shortens counts only once they are long", () => {
    expect([0, 1312, 9999, 18_200, 2_500_000].map(count)).toEqual([
      "0",
      "1,312",
      "9,999",
      "18.2K",
      "2.5M",
    ]);
  });
  it("writes sizes and relative times", () => {
    expect([10, 2048, 500 * 1024 ** 2, 1.5 * 1024 ** 3].map(bytes)).toEqual([
      "1 kB",
      "2 kB",
      "500 MB",
      "1.5 GB",
    ]);
    const now = Date.parse("2026-01-10T12:00:00Z");

    expect(ago("2026-01-10T11:59:40Z", now)).toBe("just now");
    expect(ago("2026-01-10T07:00:00Z", now)).toBe("5 hours ago");
    expect(ago("2026-01-09T11:00:00Z", now)).toBe("yesterday");
  });
  it("only links to web addresses", () => {
    expect(safeUrl("https://a.example/x")).toBe("https://a.example/x");

    for (const bad of ["javascript:alert(1)", "data:text/html,x", "nope", "", null]) {
      expect(safeUrl(bad)).toBeNull();
    }

    expect(licenseUrl("cc-by-nc-sa")).toBe("https://creativecommons.org/licenses/by-nc-sa/4.0/");
    expect(licenseUrl("all-rights-reserved")).toBeNull();
  });
});

describe("resample", () => {
  it("keeps the loudest sample in each bucket and always fills the width", () => {
    expect(resample([0, 1, 0.2, 0.4], 2)).toEqual([1, 0.4]);
    expect(resample([0.5], 3)).toEqual([0.5, 0.5, 0.5]);
    expect(resample([], 3)).toEqual([0, 0, 0]);
    expect(resample([1], 0)).toEqual([]);
    expect(
      resample(
        Array.from({ length: 500 }, (_, i) => i / 500),
        137,
      ),
    ).toHaveLength(137);
  });
});

describe("safeNext", () => {
  it("never leaves this site", () => {
    expect(safeNext("/@mara?x=1")).toBe("/@mara?x=1");

    for (const bad of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "/\t/evil.example",
      "/\n/evil.example",
      "javascript:alert(1)",
      "",
      null,
    ]) {
      expect(safeNext(bad)).toBe("/feed");
    }
  });
});

describe("parseTags", () => {
  it("accepts what people type", () =>
    expect(parseTags("#Dub, deep-house  dub\nTape")).toEqual(["dub", "deep_house", "tape"]));
});

describe("looksRemote", () => {
  it("spots handles and links", () => {
    for (const q of [
      "@a@b.example",
      "a@b.example",
      "@a@localhost.test:3000",
      "https://b.example/x",
    ]) {
      expect(looksRemote(q), q).toBe(true);
    }

    for (const q of ["dub", "@a", "https://", "https://[", "a b@c.example d"]) {
      expect(looksRemote(q), q).toBe(false);
    }
  });
});

describe("api client", () => {
  afterEach(() => vi.unstubAllGlobals());
  const answer = (status: number, body?: unknown) => {
    const f = vi.fn(
      async (_url: string, _init: RequestInit) =>
        new Response(body === undefined ? null : JSON.stringify(body), { status }),
    );

    vi.stubGlobal("fetch", f);

    return f;
  };

  it("builds addresses safely", () => {
    expect(endpointUrl("getTrack", { params: { id: "a/b c" } })).toBe("/api/v1/tracks/a%2Fb%20c");
    expect(endpointUrl("search", { query: { q: "a&b", cursor: undefined } })).toBe(
      "/api/v1/search?q=a%26b",
    );
  });
  it("sends JSON bodies and raw files", async () => {
    const f = answer(200, { ok: true });

    await api.createComment({ params: { id: "t1" }, body: { text: "hi" } } as never);
    expect(f.mock.calls[0]![1]).toMatchObject({ method: "POST", body: '{"text":"hi"}' });
    const file = new Blob(["x"], { type: "image/png" });

    await api.setAvatar({ file });
    expect(f.mock.calls[1]![1].body).toBe(file);
    expect((f.mock.calls[1]![1].headers as Record<string, string>)["content-type"]).toBe(
      "image/png",
    );
  });
  it("accepts an empty success", async () => {
    answer(204);
    await expect(api.logout()).resolves.toBeUndefined();
  });
  it("passes on the server's message and fields", async () => {
    answer(400, {
      error: { code: "validation_failed", message: "Check it.", fields: { email: "Taken" } },
    });
    await expect(api.getMe()).rejects.toMatchObject({
      status: 400,
      message: "Check it.",
      fields: { email: "Taken" },
    });
  });
  it("explains answers that are not ours", async () => {
    vi.stubGlobal("fetch", async () => new Response("<html>Bad gateway", { status: 502 }));
    await expect(api.getMe()).rejects.toMatchObject({ status: 502, code: "internal" });
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(api.getMe()).rejects.toMatchObject({ status: 0, code: "offline" });
    expect(toApiError(413, null)).toBeInstanceOf(ApiError);
  });
  it("is not mistaken for a promise", async () => {
    // Promise.resolve takes on anything with a `then`, and would wait for an endpoint called that.
    await expect(Promise.resolve(createApi())).resolves.toBeDefined();
  });
});

describe("linkedSecond", () => {
  it("reads links to a moment and nothing else", () => {
    expect(linkedSecond("#t=72")).toBe(72);
    expect(linkedSecond("#t=0")).toBe(0);

    for (const hash of ["", "#comments", "#t=", "#t=-4", "#t=1:12", "#t=9999999"]) {
      expect(linkedSecond(hash)).toBeNull();
    }
  });
});
