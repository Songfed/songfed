import { t } from "@app/i18n/node";
import sharp from "sharp";

import { AppError } from "../lib/errors.ts";
import { semaphore } from "../lib/semaphore.ts";

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"];
/** What sharp calls them; it reports AVIF as heif. */
const FORMATS = new Set<string | undefined>(["jpeg", "png", "webp", "heif", "gif"]);
const SIZES = {
  avatar: { width: 400, height: 400 },
  banner: { width: 2480, height: 520 },
  artwork: { width: 1000, height: 1000 },
};

/** A small file can unpack to a huge picture. Phones make up to 48 megapixels. */
const MAX_PIXELS = 50_000_000;
/** Each one can take 200 MB while it is drawn, so a rush of them would use up a small server. */
const inTurn = semaphore(2);

/** Crops to size and re-encodes, which also drops metadata such as a photo's location. */
export async function processImage(
  input: Buffer | string,
  kind: keyof typeof SIZES,
): Promise<Buffer> {
  try {
    // SVG and other documents can hold scripts or be slow to draw.
    const { format } = await sharp(input).metadata();

    if (!FORMATS.has(format)) {
      throw new Error(`${format} is not allowed`);
    }

    return await inTurn(() =>
      sharp(input, { limitInputPixels: MAX_PIXELS })
        .rotate()
        .resize({ ...SIZES[kind], fit: "cover", position: "centre" })
        .flatten({ background: "#ffffff" })
        .jpeg({ quality: 86, mozjpeg: true })
        .toBuffer(),
    );
  } catch {
    throw new AppError("unsupported_media_type", t("errors.badImage"));
  }
}

const LOGO_SIZE = 512;

/** A square PNG that keeps transparency. Only admins send logos, so SVG is fine too: it is drawn once, here. */
export async function processLogo(input: Buffer | string): Promise<Buffer> {
  try {
    const { format } = await sharp(input).metadata();

    if (format !== "svg" && !FORMATS.has(format)) {
      throw new Error(`${format} is not allowed`);
    }

    return await inTurn(() =>
      sharp(input, { limitInputPixels: MAX_PIXELS })
        .rotate()
        .resize({
          width: LOGO_SIZE,
          height: LOGO_SIZE,
          fit: "contain",
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .png({ compressionLevel: 9 })
        .toBuffer(),
    );
  } catch {
    throw new AppError("unsupported_media_type", t("errors.badLogo"));
  }
}
