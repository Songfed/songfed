import { createWriteStream } from "node:fs";
import { statfs } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

import { type Endpoint, type EndpointName, endpoints } from "@app/contract";
import { t } from "@app/i18n/node";
import { type Context, Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { z } from "zod";

import type { App } from "../app.ts";
import { sha256 } from "../lib/crypto.ts";
import { AppError } from "../lib/errors.ts";
import { limitBytes, TooLargeError } from "../lib/safe-fetch.ts";
import { readSession, SESSION_SECONDS, type Viewer } from "../services/auth/sessions.ts";
import { withTempDir } from "../services/processing.ts";
import { clientIp } from "./client-ip.ts";
import { handlers } from "./handlers/index.ts";
import { issueText } from "./issue-text.ts";

const COOKIE = "session";
const MAX_JSON_BYTES = 256 * 1024;

/** One route for each entry in the contract: checks, then the handler, then the response shape. */
export function createApi(app: App) {
  const api = new Hono();
  for (const [name, endpoint] of Object.entries(endpoints) as [EndpointName, Endpoint][]) {
    api.on(endpoint.method, endpoint.path, async (c) => {
      const setSession = (token: string | null) => writeSession(app, c, token);
      const { viewer, token } = await getViewer(app, c);
      if (endpoint.auth !== "none" && endpoint.auth !== "optional")
        authorize(endpoint.auth, viewer);
      if (endpoint.confirmed && app.mailer.enabled && !viewer?.emailVerified) {
        throw new AppError("forbidden", t("errors.confirmEmailFirst"));
      }
      if (viewer && endpoint.method !== "GET") app.limiter.take(`write:${viewer.id}`, 240, 60);

      // Before the file arrives, so a refused upload costs nothing.
      if (viewer && endpoint.upload) app.limiter.take(`upload:${viewer.id}`, 100, 3600);
      const ip = clientIp(app, c);
      const input = {
        app,
        viewer,
        ip,
        token,
        setSession,
        listener: viewer
          ? `user:${viewer.id}`
          : `anon:${sha256(`${ip}|${c.req.header("user-agent") ?? ""}`).slice(0, 32)}`,
        params: check(endpoint.params, c.req.param()),
        query: check(endpoint.query, c.req.query()),
        body: endpoint.body ? check(endpoint.body, await readJson(c)) : undefined,
      };
      // The contract ties each handler to its input; the loop can't express that.
      const handle = handlers[name] as (input: unknown) => Promise<unknown>;
      const result = endpoint.upload
        ? await receiveFile(app, c, endpoint.upload, (file) => handle({ ...input, file }))
        : await handle(input);

      c.header("cache-control", "private, no-store");
      if (!endpoint.response) return c.body(null, 204);
      const shaped = endpoint.response.safeParse(result);
      if (!shaped.success) throw new Error(`${name} broke the contract: ${shaped.error.message}`);
      return c.json(shaped.data as object, endpoint.status ?? 200);
    });
  }
  api.all("*", () => {
    throw new AppError("not_found", t("errors.noEndpoint"));
  });
  return api;
}

export async function getViewer(
  app: App,
  c: Context,
): Promise<{ viewer: Viewer | null; token: string }> {
  const token = getCookie(c, COOKIE) ?? "";
  const session = token ? await readSession(app, token) : null;
  if (session?.renewed) writeSession(app, c, token);
  return { viewer: session?.viewer ?? null, token };
}

function writeSession(app: App, c: Context, token: string | null) {
  const options = {
    path: "/",
    httpOnly: true,
    sameSite: "Lax",
    secure: app.config.secure,
  } as const;
  if (token) setCookie(c, COOKIE, token, { ...options, maxAge: SESSION_SECONDS });
  else deleteCookie(c, COOKIE, options);
}

function authorize(needed: "required" | "moderator" | "admin", viewer: Viewer | null) {
  if (!viewer) throw new AppError("unauthorized", t("errors.signIn"));
  if (
    (needed === "moderator" && !viewer.isModerator) ||
    (needed === "admin" && viewer.role !== "admin")
  ) {
    throw new AppError("forbidden", t("errors.noPermission"));
  }
}

/** PostgreSQL can't store a NUL character in text. */
const hasNul = (value: unknown): boolean =>
  typeof value === "string"
    ? value.includes("\0")
    : typeof value === "object" && value !== null && Object.values(value).some(hasNul);

function check(schema: z.ZodType | undefined, value: unknown): unknown {
  if (!schema) return undefined;
  if (hasNul(value)) throw new AppError("validation_failed", t("errors.badCharacter"));
  const parsed = schema.safeParse(value);
  if (parsed.success) return parsed.data;
  const fields: Record<string, string> = {};
  for (const issue of parsed.error.issues)
    fields[issue.path.join(".") || "body"] ??= issueText(issue);
  throw new AppError("validation_failed", Object.values(fields)[0] ?? t("errors.checkValues"), {
    fields,
  });
}

async function readJson(c: Context): Promise<unknown> {
  if (!/^application\/json\b/i.test(c.req.header("content-type") ?? "")) {
    throw new AppError("unsupported_media_type", t("errors.sendJson"));
  }
  if (!c.req.raw.body) return {};
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of Readable.fromWeb(c.req.raw.body as never)) {
    size += (chunk as Buffer).length;
    if (size > MAX_JSON_BYTES) throw new AppError("payload_too_large", t("errors.tooMuchText"));
    chunks.push(chunk as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString() || "{}");
  } catch {
    throw new AppError("validation_failed", t("errors.badJson"));
  }
}

/** A full disk also stops the database, so uploads end before that. */
async function assertFreeSpace(app: App, incoming: number) {
  const places = [tmpdir(), ...(app.config.S3_BUCKET ? [] : [app.config.STORAGE_DIR])];
  for (const place of places) {
    const { bavail, bsize } = await statfs(place);
    if (bavail * bsize - 2 * incoming < app.config.MIN_FREE_BYTES) {
      app.log.error(
        { place, freeBytes: bavail * bsize },
        "refused an upload: the disk is almost full",
      );
      throw new AppError("payload_too_large", t("errors.diskFull"));
    }
  }
}

async function receiveFile<T>(
  app: App,
  c: Context,
  kind: "audio" | "image",
  use: (path: string) => Promise<T>,
): Promise<T> {
  const max = kind === "audio" ? app.config.MAX_AUDIO_BYTES : app.config.MAX_IMAGE_BYTES;
  const tooLarge = () =>
    new AppError(
      "payload_too_large",
      t("errors.fileTooLarge", { size: Math.floor(max / 1024 / 1024) }),
    );
  if (Number(c.req.header("content-length") ?? 0) > max) throw tooLarge();
  const { body } = c.req.raw;
  if (!body) throw new AppError("validation_failed", t("errors.fileEmpty"));
  if (kind === "audio") await assertFreeSpace(app, Number(c.req.header("content-length") ?? 0));
  return withTempDir(async (dir) => {
    const path = join(dir, "upload");
    let size = 0;
    const source = Readable.fromWeb(body as never);
    source.on("data", (chunk: Buffer) => {
      size += chunk.length;
    });
    try {
      await pipeline(source, limitBytes(max), createWriteStream(path));
    } catch (error) {
      if (error instanceof TooLargeError) throw tooLarge();
      throw new AppError("validation_failed", t("errors.uploadInterrupted"));
    }
    if (size === 0) throw new AppError("validation_failed", t("errors.fileEmpty"));
    return use(path);
  });
}
