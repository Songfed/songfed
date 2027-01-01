import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import type { Server } from "node:http";
import { createServer as createNetServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

import { type Client, createClient, type Me, type Track } from "@app/contract";
import { serve } from "@hono/node-server";
import { pino } from "pino";
import postgres from "postgres";
import sharp from "sharp";
import { inject } from "vitest";

import { loadConfig } from "../src/config.ts";
import { createApp, type Running } from "../src/create-app.ts";
import { createServer } from "../src/http/server.ts";

const run = promisify(execFile);

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const freePort = () =>
  new Promise<number>((resolve) => {
    const server = createNetServer().listen(0, "127.0.0.1", () => {
      const { port } = server.address() as { port: number };

      server.close(() => resolve(port));
    });
  });

export type Person = { api: Client; me: Me; cookie: () => string };
export type Instance = {
  running: Running;
  origin: string;
  domain: string;
  /** Signs up a new person. */
  join: (username: string, extra?: { email?: string }) => Promise<Person>;
  /** A client that is signed out. */
  anonymous: () => Person["api"];
  stop: () => Promise<void>;
};

/** A client that keeps cookies, like a browser. */
export function browser(origin: string) {
  let cookie = "";
  const api = createClient({
    baseUrl: origin,
    fetch: async (url, init) => {
      const response = await fetch(url, {
        ...init,
        headers: { ...(init?.headers as object), origin, ...(cookie ? { cookie } : {}) },
      });

      for (const set of response.headers.getSetCookie()) {
        const [pair = ""] = set.split(";");

        cookie = /max-age=0/i.test(set) ? "" : pair;
      }

      return response;
    },
  });

  return { api, cookie: () => cookie };
}

export async function startInstance(env: Record<string, string> = {}): Promise<Instance> {
  const admin = postgres(inject("databaseUrl"), { max: 1, onnotice: () => {} });
  const name = `test_${randomBytes(6).toString("hex")}`;

  await admin.unsafe(`create database ${name}`);
  const url = new URL(inject("databaseUrl"));

  url.pathname = `/${name}`;
  const port = await freePort();
  const dir = await mkdtemp(join(tmpdir(), "test-media-"));
  const config = loadConfig({
    NODE_ENV: "test",
    PUBLIC_URL: `http://localhost:${port}`,
    PORT: String(port),
    DATABASE_URL: url.href,
    STORAGE_DIR: dir,
    DATABASE_POOL: "5",
    FEDERATION_ALLOW_PRIVATE: "true",
    DISABLE_RATE_LIMITS: "true",
    WEB_ORIGIN: "http://127.0.0.1:9",
    LOG_LEVEL: process.env.TEST_LOG ?? "silent",
    FFMPEG_PATH: process.env.FFMPEG_PATH,
    FFPROBE_PATH: process.env.FFPROBE_PATH,
    ...env,
  });
  const running = await createApp(config, pino({ level: config.LOG_LEVEL }));

  running.startWorkers();
  const server = serve({
    fetch: createServer(running.app).fetch,
    port,
    hostname: "localhost",
  }) as Server;

  if (!server.listening) {
    await once(server, "listening");
  }

  return {
    running,
    origin: config.origin,
    domain: config.domain,
    join: async (username, extra = {}) => {
      const { api, cookie } = browser(config.origin);
      const me = await api.register({
        body: { username, email: extra.email ?? `${username}@example.com`, password: PASSWORD },
      });

      return { api, me, cookie };
    },
    anonymous: () => browser(config.origin).api,
    stop: async () => {
      server.close();
      server.closeAllConnections();
      await running.stop();
      await admin.unsafe(`drop database if exists ${name} with (force)`);
      await admin.end();
      await rm(dir, { recursive: true, force: true });
    },
  };
}

export const PASSWORD = "correct horse battery";

/** Asks again until the answer is truthy. */
export async function until<T>(
  what: string,
  ask: () => Promise<T | null | undefined | false>,
  timeoutMs = 20_000,
): Promise<T> {
  const end = Date.now() + timeoutMs;
  let last: unknown;

  while (Date.now() < end) {
    try {
      const value = await ask();

      if (value) {
        return value;
      }
    } catch (error) {
      last = error;
    }

    await sleep(100);
  }

  throw new Error(`Timed out waiting for ${what}${last ? `: ${last}` : ""}`);
}

/** A tone that gets louder, so its waveform has a known shape. */
export async function makeAudio(format: string, { seconds = 3, title = "" } = {}): Promise<File> {
  const dir = await mkdtemp(join(tmpdir(), "test-audio-"));
  const path = join(dir, `tone.${format}`);

  await run(process.env.FFMPEG_PATH ?? "ffmpeg", [
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    `sine=frequency=440:duration=${seconds}`,
    "-af",
    `volume='t/${seconds}':eval=frame`,
    ...(title ? ["-metadata", `title=${title}`] : []),
    "-y",
    path,
  ]);
  const file = new File([await readFile(path)], `tone.${format}`, {
    type: "application/octet-stream",
  });

  await rm(dir, { recursive: true });

  return file;
}

let sample: File | undefined;

export async function publishTrack(
  person: Person,
  title: string,
  extra: Parameters<Client["updateTrack"]>[0]["body"] = {},
): Promise<Track> {
  sample ??= await makeAudio("mp3");
  const { id } = await person.api.uploadTrack({ query: { filename: "tone.mp3" }, file: sample });

  await person.api.updateTrack({
    params: { id },
    body: { title, slug: undefined, visibility: "public", ...extra },
  });

  return until(`${title} to be ready`, async () => {
    const track = await person.api.getTrack({ params: { id } });

    if (track.state === "failed") {
      throw new Error("processing failed");
    }

    // The publish date is saved just after the track becomes ready.
    const settled = track.publishedAt !== null || track.visibility === "private";

    return track.state === "ready" && settled && track;
  });
}

export async function failure(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    const { status, code, message, fields } = error as {
      status: number;
      code: string;
      message: string;
      fields: Record<string, string>;
    };

    return { status, code, message, fields };
  }

  throw new Error("Expected the request to fail");
}

/** A picture to upload. */
export const image = async (color = "#cc3300") =>
  new Blob(
    [
      new Uint8Array(
        await sharp({ create: { width: 900, height: 700, channels: 3, background: color } })
          .png()
          .toBuffer(),
      ),
    ],
    { type: "image/png" },
  );
