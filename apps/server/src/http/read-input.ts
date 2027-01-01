import { Readable } from "node:stream";

import { t } from "@app/i18n/node";
import type { Context } from "hono";
import type { z } from "zod";

import { AppError } from "../lib/errors.ts";
import { issueText } from "./issue-text.ts";

/** Room for a list of 5,000 accounts or a long list of blocked servers. */
const MAX_JSON_BYTES = 1024 * 1024;

/** PostgreSQL can't store a NUL character in text. */
const hasNul = (value: unknown): boolean =>
  typeof value === "string"
    ? value.includes("\0")
    : typeof value === "object" && value !== null && Object.values(value).some(hasNul);

/** The value in the shape of its schema, or an error that names the wrong fields. */
export function check(schema: z.ZodType | undefined, value: unknown): unknown {
  if (!schema) {
    return undefined;
  }

  if (hasNul(value)) {
    throw new AppError("validation_failed", t("errors.badCharacter"));
  }

  const parsed = schema.safeParse(value);

  if (parsed.success) {
    return parsed.data;
  }

  const fields: Record<string, string> = {};

  for (const issue of parsed.error.issues) {
    fields[issue.path.join(".") || "body"] ??= issueText(issue);
  }

  throw new AppError("validation_failed", Object.values(fields)[0] ?? t("errors.checkValues"), {
    fields,
  });
}

export async function readJson(c: Context): Promise<unknown> {
  if (!/^application\/json\b/i.test(c.req.header("content-type") ?? "")) {
    throw new AppError("unsupported_media_type", t("errors.sendJson"));
  }

  if (!c.req.raw.body) {
    return {};
  }

  const chunks: Buffer[] = [];
  let size = 0;

  for await (const chunk of Readable.fromWeb(c.req.raw.body as never)) {
    size += (chunk as Buffer).length;

    if (size > MAX_JSON_BYTES) {
      throw new AppError("payload_too_large", t("errors.tooMuchText"));
    }

    chunks.push(chunk as Buffer);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString() || "{}");
  } catch {
    throw new AppError("validation_failed", t("errors.badJson"));
  }
}
