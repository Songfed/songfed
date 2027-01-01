import { createWriteStream } from "node:fs";
import { statfs } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

import { t } from "@app/i18n/node";
import type { Context } from "hono";

import type { App } from "../app.ts";
import { AppError } from "../lib/errors.ts";
import { limitBytes, TooLargeError } from "../lib/safe-fetch.ts";
import { withTempDir } from "../services/processing.ts";

/** What the uploads that are arriving now may still write. */
let promised = 0;

/**
 * A full disk also stops the database, so uploads end before that. Those that
 * arrive at the same time count too, or together they could still fill it.
 */
async function withFreeSpace<T>(app: App, incoming: number, work: () => Promise<T>): Promise<T> {
  const needed = 2 * incoming; // the temporary file and the stored one

  promised += needed;

  try {
    const places = [tmpdir()];

    if (!app.config.S3_BUCKET) {
      places.push(app.config.STORAGE_DIR);
    }

    for (const place of places) {
      const { bavail, bsize } = await statfs(place);

      if (bavail * bsize - promised < app.config.MIN_FREE_BYTES) {
        app.log.error(
          { place, freeBytes: bavail * bsize, promisedBytes: promised },
          "refused an upload: the disk is almost full",
        );
        throw new AppError("payload_too_large", t("errors.diskFull"));
      }
    }

    return await work();
  } finally {
    promised -= needed;
  }
}

/** Saves the request's body to a temporary file for as long as `use` runs. */
export async function receiveFile<T>(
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
  // A body can come without its length. Then it may be as long as is allowed.
  const length = Number(c.req.header("content-length")) || max;

  if (length > max) {
    throw tooLarge();
  }

  const { body } = c.req.raw;

  if (!body) {
    throw new AppError("validation_failed", t("errors.fileEmpty"));
  }

  return withFreeSpace(app, length, () =>
    withTempDir(async (dir) => {
      const path = join(dir, "upload");
      let size = 0;
      const source = Readable.fromWeb(body as never);

      source.on("data", (chunk: Buffer) => {
        size += chunk.length;
      });

      try {
        await pipeline(source, limitBytes(max), createWriteStream(path));
      } catch (error) {
        if (error instanceof TooLargeError) {
          throw tooLarge();
        }

        throw new AppError("validation_failed", t("errors.uploadInterrupted"));
      }

      if (size === 0) {
        throw new AppError("validation_failed", t("errors.fileEmpty"));
      }

      return use(path);
    }),
  );
}
