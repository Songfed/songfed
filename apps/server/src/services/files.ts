import type { App } from "../app.ts";
import { randomToken } from "../lib/crypto.ts";
import { processImage, processLogo } from "../media/images.ts";

/** Stores a new image, or none, and schedules the old file for deletion. */
export async function replaceImage(
  app: App,
  kind: "avatar" | "banner" | "artwork" | "logo",
  previous: string | null,
  file: string | Buffer | null,
): Promise<string | null> {
  let key: string | null = null;
  if (file !== null) {
    const logo = kind === "logo";
    const bytes = logo ? await processLogo(file) : await processImage(file, kind);
    key = `images/${randomToken(16)}.${logo ? "png" : "jpg"}`;
    await app.storage.putBytes(key, bytes, logo ? "image/png" : "image/jpeg");
  }
  if (previous && !/^https?:/.test(previous))
    await app.jobs.add("delete-files", { keys: [previous] });
  return key;
}
