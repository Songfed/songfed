import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import brand from "@app/brand";
import { z } from "zod";

const flag = (fallback: boolean) =>
  z
    .enum(["true", "false", "1", "0", ""])
    .optional()
    .transform((value) => {
      if (value === undefined || value === "") {
        return fallback;
      }

      return value === "true" || value === "1";
    });
const number = (fallback: number) => z.coerce.number().int().positive().default(fallback);
const optional = z
  .string()
  .optional()
  .transform((value) => value || undefined);

const Env = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  /** Public address, e.g. https://music.example. Can't change once other servers know it. */
  PUBLIC_URL: z.url({ protocol: /^https?$/ }).default("http://localhost:3000"),
  HOST: z.string().default("127.0.0.1"),
  PORT: number(3000),
  WEB_ORIGIN: z.url().default("http://127.0.0.1:3001"),
  DATABASE_URL: z.string().default("postgres://postgres:postgres@127.0.0.1:5432/app"),
  DATABASE_POOL: number(10),
  /** Whether to believe X-Forwarded-For. Turn on only behind your own reverse proxy. */
  TRUST_PROXY: flag(false),

  INSTANCE_NAME: z.string().default(brand.name),
  INSTANCE_DESCRIPTION: z.string().default(brand.welcome),
  CONTACT_EMAIL: optional,
  REGISTRATION_OPEN: flag(true),

  STORAGE_DIR: z.string().default("./data/media"),
  S3_BUCKET: optional,
  S3_REGION: z.string().default("auto"),
  S3_ENDPOINT: optional,
  S3_ACCESS_KEY_ID: optional,
  S3_SECRET_ACCESS_KEY: optional,

  SMTP_URL: optional,
  MAIL_FROM: optional,

  MAX_AUDIO_BYTES: number(500 * 1024 * 1024),
  MAX_IMAGE_BYTES: number(10 * 1024 * 1024),
  MAX_TRACK_SECONDS: number(6 * 60 * 60),
  /** Per account, originals and streams together. */
  USER_QUOTA_BYTES: number(20 * 1024 * 1024 * 1024),
  /** Uploads stop when less than this is free on the disk. */
  MIN_FREE_BYTES: number(1024 * 1024 * 1024),
  TRANSCODE_CONCURRENCY: number(2),
  /** Fetch remote audio once to draw its waveform. */
  REMOTE_WAVEFORMS: flag(true),
  FFMPEG_PATH: z.string().default("ffmpeg"),
  FFPROBE_PATH: z.string().default("ffprobe"),

  /** Lets federation reach private addresses. Only for local testing. */
  FEDERATION_ALLOW_PRIVATE: flag(false),
  /** Turns request limits off. Only for tests. */
  DISABLE_RATE_LIMITS: flag(false),
  LOG_LEVEL: z.enum(["trace", "debug", "info", "warn", "error", "silent"]).default("info"),
});

export function loadConfig(env: Record<string, string | undefined> = process.env) {
  const parsed = Env.safeParse(env);

  if (!parsed.success) {
    throw new Error(`Invalid configuration:\n${z.prettifyError(parsed.error)}`);
  }

  const values = parsed.data;
  const url = new URL(values.PUBLIC_URL);

  if (url.pathname !== "/" || url.search || url.hash) {
    throw new Error("PUBLIC_URL must be an origin without a path, e.g. https://music.example");
  }

  if (values.S3_BUCKET && !(values.S3_ACCESS_KEY_ID && values.S3_SECRET_ACCESS_KEY)) {
    throw new Error("S3_BUCKET also needs S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY");
  }

  if (
    values.NODE_ENV === "production" &&
    url.protocol === "https:" &&
    values.FEDERATION_ALLOW_PRIVATE
  ) {
    throw new Error("FEDERATION_ALLOW_PRIVATE is only for local testing");
  }

  const { version } = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  ) as {
    version: string;
  };

  return {
    ...values,
    STORAGE_DIR: resolve(values.STORAGE_DIR),
    origin: url.origin,
    domain: url.host,
    secure: url.protocol === "https:",
    version,
    userAgent: `${brand.slug}/${version} (+${url.origin})`,
  };
}

export type Config = ReturnType<typeof loadConfig>;
