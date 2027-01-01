import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { endpoints } from "@app/contract";
import { describe, expect, it } from "vitest";

import { loadConfig } from "../src/config.ts";
import { readComment } from "../src/federation/remote/comment-text.ts";
import { networkOf } from "../src/http/client-ip.ts";
import { handlers } from "../src/http/handlers/index.ts";
import { parseRange } from "../src/http/media.ts";
import { hashPassword, verifyPassword } from "../src/lib/crypto.ts";
import { afterKeyset, decodeKeyset, encodeKeyset } from "../src/lib/cursor.ts";
import { RateLimiter } from "../src/lib/rate-limit.ts";
import { downloadRemote, isPublicAddress } from "../src/lib/safe-fetch.ts";
import { cleanHtml, formatTime, htmlToText, slugify, textToHtml } from "../src/lib/text.ts";
import { toWaveform } from "../src/media/ffmpeg.ts";
import { LocalStorage, S3Storage, type Storage } from "../src/storage.ts";

describe("visitors' addresses", () => {
  it("counts one IPv6 network as one visitor", () => {
    expect(networkOf("2001:db8:1:2:aaaa::1")).toBe(networkOf("2001:db8:1:2:bbbb::9"));
    expect(networkOf("2001:db8:1:3::1")).not.toBe(networkOf("2001:db8:1:2::1"));
    expect(networkOf("::ffff:192.0.2.7")).toBe("192.0.2.7");
    expect(networkOf("unknown")).toBe("unknown");
  });
});

describe("text", () => {
  it("makes addresses from titles in any script", () => {
    expect(slugify("  Café del Mar (Live!) ")).toBe("cafe-del-mar-live");
    expect(slugify("Мой трек")).toBe("мой-трек");
    expect(slugify("Երգ №1")).toBe("երգ-no1");
    expect(slugify("🔥🔥")).toBe("");
  });
  it("escapes text and links addresses without the final punctuation", () => {
    expect(textToHtml("a < b\n\nsee https://x.example/?a=1&b=2.")).toBe(
      '<p>a &#60; b</p><p>see <a href="https://x.example/?a=1&#38;b=2" rel="nofollow noopener noreferrer" target="_blank">x.example/?a=1&#38;b=2</a>.</p>',
    );
  });
  it("cleans foreign HTML", () => {
    const html = cleanHtml(
      '<p onclick="x()">Hi<script>alert(1)</script> <a href="javascript:alert(1)">bad</a> <a href="https://ok.example" onmouseover="x">ok</a><iframe src="//e"></iframe></p>',
    );

    expect(html).not.toMatch(/onclick|script|iframe|onmouseover/);
    expect(html).toContain('href="https://ok.example"');
  });
  it("turns HTML into text", () => {
    expect(htmlToText("<p>One<br>two &amp; &lt;three&gt;</p><p>Four</p>")).toBe(
      "One\ntwo & <three>\n\nFour",
    );
    expect(formatTime(83_000)).toBe("1:23");
    expect(formatTime(3_723_000)).toBe("1:02:03");
  });
});

describe("remote comments", () => {
  it("reads the moment and drops mentions", () => {
    const html =
      '<p><span class="h-card"><a href="https://a.example/@al" class="u-url mention">@<span>al</span></a></span> <a href="https://a.example/@al/x#t=83">1:23</a> big drop</p>';

    expect(readComment(html, 200_000)).toEqual({
      timestampMs: 83_000,
      html: "<p>big drop</p>",
      text: "big drop",
    });
    expect(readComment(html, 10_000).timestampMs).toBeNull();
  });
  const mastodon = (words: string) =>
    `<p><span class="h-card" translate="no"><a href="https://a.example/@al" class="u-url mention">@<span>al</span></a></span> ${words}</p>`;

  it.each([
    ["1:12 love this", 72_000, "love this"],
    ["0:05 – that intro", 5_000, "that intro"],
    ["1:12: the drop", 72_000, "the drop"],
    ["<br />1:12<br />the drop", 72_000, "the drop"],
    ["1:02:03 &lt;3 this mix", 3_723_000, "<3 this mix"],
    ["62:03 same moment", 3_723_000, "same moment"],
    ["1:12 am I dreaming?", 72_000, "am I dreaming?"],
    ["1:12", 72_000, "1:12"],
  ])("pins a reply that starts with a time: %s", (words, timestampMs, text) => {
    expect(readComment(mastodon(words), 4_000_000)).toMatchObject({ timestampMs, text });
    expect(readComment(`<p>${words}</p>`, 4_000_000)).toMatchObject({ timestampMs, text });
    expect(readComment(words, 4_000_000)).toMatchObject({ timestampMs, text });
  });
  it("reads the time in a paragraph of its own after the mention", () => {
    const html = `${mastodon("")}<p>1:12 love this</p><p>Really</p>`;

    expect(readComment(html, 200_000)).toEqual({
      timestampMs: 72_000,
      html: "<p>love this</p><p>Really</p>",
      text: "love this\n\nReally",
    });
  });
  it("keeps a hashtag at the start, which Mastodon also marks as a mention", () => {
    const tag =
      '<a href="https://a.example/tags/bass" class="mention hashtag" rel="tag">#<span>bass</span></a>';

    expect(readComment(mastodon(`${tag} is loud`), null).text).toBe("#bass is loud");
  });
  it.each([
    "1:12 pm works for me",
    "1:12am works for me",
    "9:75 is no time",
    "1:12:3 is no time",
    "1:125 is no time",
    "99:59 is past the end",
    "see you at 1:12",
    "11:2 is a score",
  ])("leaves other numbers alone: %s", (words) => {
    expect(readComment(mastodon(words), 4_000_000)).toEqual({
      timestampMs: null,
      html: `<p>${words}</p>`,
      text: words,
    });
  });
  it("needs to know the length of the track before it trusts a typed time", () => {
    expect(readComment(mastodon("1:12 love this"), null)).toMatchObject({
      timestampMs: null,
      text: "1:12 love this",
    });
  });
  it("leaves ordinary links alone", () => {
    expect(readComment('<p>see <a href="https://b.example">this</a></p>', null)).toMatchObject({
      timestampMs: null,
      text: "see this",
    });
  });
});

describe("ranges", () => {
  it.each([
    ["bytes=0-9", { start: 0, end: 9 }],
    ["bytes=90-", { start: 90, end: 99 }],
    ["bytes=-10", { start: 90, end: 99 }],
    ["bytes=50-500", { start: 50, end: 99 }],
    ["bytes=100-", "invalid"],
    ["bytes=9-1", "invalid"],
    ["bytes=-0", "invalid"],
    ["bytes=0-1,5-6", null],
    ["items=0-1", null],
    [undefined, null],
  ])("%s", (header, expected) => expect(parseRange(header, 100)).toEqual(expected));
});

describe("cursors", () => {
  it("survives a round trip and refuses nonsense", () => {
    const key = {
      at: new Date("2026-01-02T03:04:05.678Z"),
      id: "0190f3d2-0000-7000-8000-000000000001",
    };

    expect(decodeKeyset(encodeKeyset(key))).toEqual(key);
    expect(afterKeyset(undefined, "a", "b")).toBeUndefined();

    for (const bad of [
      "x",
      Buffer.from("1.drop table").toString("base64url"),
      Buffer.from("9".repeat(16)).toString("base64url"),
    ]) {
      expect(() => decodeKeyset(bad)).toThrow();
    }
  });
});

describe("limits and passwords", () => {
  it("refuses after the limit and recovers with time", () => {
    const limiter = new RateLimiter(true);

    for (let i = 0; i < 3; i++) {
      limiter.take("k", 3, 60, 0);
    }

    expect(() => limiter.take("k", 3, 60, 1000)).toThrow(/Too many/);
    expect(() => limiter.take("other", 3, 60, 1000)).not.toThrow();
    expect(() => limiter.take("k", 3, 60, 21_000)).not.toThrow();
  });
  it("checks passwords", async () => {
    const hash = await hashPassword("long enough one");

    expect(await verifyPassword(hash, "long enough one")).toBe(true);
    expect(await verifyPassword(hash, "long enough two")).toBe(false);
    expect(await verifyPassword(undefined, "anything")).toBe(false);
  });
});

describe("waveform", () => {
  it("scales to 0 to 100 at any length", () => {
    for (const length of [1, 37, 500, 12_345]) {
      const wave = toWaveform(Array.from({ length }, (_, i) => i + 1));

      expect(wave).toHaveLength(500);
      expect(Math.max(...wave)).toBe(100);
      expect(Math.min(...wave)).toBeGreaterThanOrEqual(0);
    }

    expect(toWaveform([0, 0])).toEqual(Array(500).fill(0));
  });
});

describe("requests to other servers", () => {
  it("knows private addresses", () => {
    for (const address of [
      "127.0.0.1",
      "10.1.2.3",
      "192.168.1.1",
      "169.254.169.254",
      "::1",
      "fd00::1",
      "::ffff:127.0.0.1",
      "0.0.0.0",
      "100.64.0.1",
    ]) {
      expect(isPublicAddress(address), address).toBe(false);
    }

    expect(isPublicAddress("93.184.216.34")).toBe(true);
  });
  it("doesn't download from this machine, by address or by name", async () => {
    let hits = 0;
    const local = createServer((_, response) => {
      hits++;
      response.end("secret");
    });

    await new Promise<void>((resolve) => local.listen(0, resolve));
    const { port } = local.address() as AddressInfo;
    const config = loadConfig({});

    for (const url of [
      `http://127.0.0.1:${port}/`,
      `http://localhost:${port}/`,
      `http://[::1]:${port}/`,
      "file:///etc/passwd",
    ]) {
      await expect(downloadRemote(config, url, "/tmp/never", 1000)).rejects.toThrow();
    }

    expect(hits).toBe(0);
    local.close();
  });
});

describe("storage", () => {
  it("keeps local files inside its folder", async () => {
    const dir = await mkdtemp(join(tmpdir(), "test-store-"));
    const storage: Storage = new LocalStorage(dir);

    await storage.putBytes("images/a.jpg", Buffer.from("0123456789"), "image/jpeg");
    expect(await storage.size("images/a.jpg")).toBe(10);
    const part = await storage.read("images/a.jpg", { start: 2, end: 4 });

    expect(Buffer.concat(await part.toArray()).toString()).toBe("234");
    await storage.delete("images/a.jpg");
    await storage.delete("images/a.jpg");
    expect(await storage.size("images/a.jpg")).toBeNull();
    await expect(storage.putBytes("../../escape", Buffer.from("x"), "")).rejects.toThrow(
      /Bad storage key/,
    );
    await rm(dir, { recursive: true });
  });

  it("speaks S3", async () => {
    const files = new Map<string, Buffer>();
    const s3 = createServer(async (request, response) => {
      const key = new URL(request.url ?? "", "http://x").pathname;
      const chunks: Buffer[] = [];

      for await (const chunk of request) {
        chunks.push(chunk as Buffer);
      }

      const file = files.get(key);

      if (request.method === "PUT") {
        files.set(key, Buffer.concat(chunks));
      } else if (request.method === "DELETE") {
        files.delete(key);
      } else if (key.replace(/\/$/, "") === "/bucket") {
        response.statusCode = 200;
      } else if (!file) {
        response.statusCode = 404;
      } else {
        const [, from, to] = /bytes=(\d+)-(\d+)/.exec(request.headers.range ?? "") ?? [];
        const body = from ? file.subarray(Number(from), Number(to) + 1) : file;

        response.statusCode = from ? 206 : 200;
        response.setHeader("content-length", body.length);

        return response.end(request.method === "HEAD" ? undefined : body);
      }

      response.end();
    });

    await new Promise<void>((resolve) => s3.listen(0, "127.0.0.1", resolve));
    const { port } = s3.address() as AddressInfo;
    const dir = await mkdtemp(join(tmpdir(), "test-s3-"));
    const env = {
      S3_BUCKET: "bucket",
      S3_ENDPOINT: `http://127.0.0.1:${port}`,
      S3_ACCESS_KEY_ID: "k",
      S3_SECRET_ACCESS_KEY: "s",
    };
    const storage = new S3Storage(loadConfig(env), "bucket");

    await storage.check();
    await writeFile(join(dir, "in"), "hello world");
    await storage.putFile("tracks/a.mp3", join(dir, "in"), "audio/mpeg");
    expect(files.get("/bucket/tracks/a.mp3")?.toString()).toBe("hello world");
    expect(await storage.size("tracks/a.mp3")).toBe(11);
    expect(await storage.size("nope")).toBeNull();
    const part = await storage.read("tracks/a.mp3", { start: 6, end: 10 });

    expect(Buffer.concat(await part.toArray()).toString()).toBe("world");
    await storage.download("tracks/a.mp3", join(dir, "out"));
    expect(await readFile(join(dir, "out"), "utf8")).toBe("hello world");
    await storage.delete("tracks/a.mp3");
    expect(files.size).toBe(0);
    await rm(dir, { recursive: true });
    s3.close();
    s3.closeAllConnections();
  });
});

describe("configuration", () => {
  it("explains what is wrong", () => {
    expect(() => loadConfig({ PUBLIC_URL: "nope" })).toThrow(/PUBLIC_URL/);
    expect(() => loadConfig({ PUBLIC_URL: "https://a.example/sub" })).toThrow(/without a path/);
    expect(() => loadConfig({ S3_BUCKET: "b" })).toThrow(/S3_ACCESS_KEY_ID/);
    expect(() =>
      loadConfig({
        NODE_ENV: "production",
        PUBLIC_URL: "https://a.example",
        FEDERATION_ALLOW_PRIVATE: "true",
      }),
    ).toThrow(/local testing/);
  });
});

describe("contract", () => {
  it("has a handler for every endpoint and no two alike", () => {
    expect(Object.keys(handlers).sort()).toEqual(Object.keys(endpoints).sort());
    const routes = Object.values(endpoints).map((e) => `${e.method} ${e.path}`);

    expect(new Set(routes).size).toBe(routes.length);
  });
});
