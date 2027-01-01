import type { App } from "../app.ts";
import type { Tx } from "../db/index.ts";
import { randomToken } from "../lib/crypto.ts";
import { processImage, processLogo } from "../media/images.ts";
import { isStored } from "../present/index.ts";

type Kind = "avatar" | "banner" | "artwork" | "logo";

/** Stores an image under a new key. */
export async function storeImage(app: App, kind: Kind, file: string | Buffer): Promise<string> {
  const logo = kind === "logo";
  const bytes = logo ? await processLogo(file) : await processImage(file, kind);
  const key = `images/${randomToken(16)}.${logo ? "png" : "jpg"}`;

  await app.storage.putBytes(key, bytes, logo ? "image/png" : "image/jpeg");

  return key;
}

/**
 * Stores a new image, or none. `save` writes its key to the row that it belongs to
 * and returns the key that was there. The old file goes only when that is done,
 * and the new one goes when it fails, so no row ever names a missing file.
 */
export async function replaceImage(
  app: App,
  kind: Kind,
  file: string | null,
  save: (tx: Tx, key: string | null) => Promise<string | null | undefined>,
) {
  // Before the transaction: drawing takes long, and would hold a database connection.
  const key = file === null ? null : await storeImage(app, kind, file);

  try {
    await app.db.transaction(async (tx) => {
      const previous = await save(tx, key);

      if (isStored(previous)) {
        await app.jobs.add("delete-files", { keys: [previous] }, { tx });
      }
    });
  } catch (error) {
    if (key) {
      await app.jobs.add("delete-files", { keys: [key] });
    }

    throw error;
  }
}
