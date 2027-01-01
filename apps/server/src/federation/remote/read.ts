import { Link, type Object as APObject, PUBLIC_COLLECTION } from "@fedify/vocab";

import { httpUrl } from "../../lib/text.ts";
import type { Loaders } from "./loaders.ts";

export const text = (value: { toString(): string } | null | undefined, max: number) =>
  (value?.toString() ?? "").replace(/\0/g, "").slice(0, max);

export async function imageOf(
  object: APObject,
  kind: "icon" | "image",
  loaders: Loaders,
): Promise<string | null> {
  const images = [];
  const all = { ...loaders, suppressError: true };

  try {
    for await (const image of kind === "icon" ? object.getIcons(all) : object.getImages(all)) {
      images.push(image);
    }
  } catch {
    // Pictures are optional.
  }

  // PeerTube lists the same picture in several sizes, the smallest first.
  const fitting = images.filter((image) => (image.width ?? 0) <= 1000);
  const best = fitting.sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0] ?? images[0];
  const url = best?.url;

  return httpUrl(url instanceof Link ? url.href : url);
}

/** The web page of an object: a plain URL or a text/html link. */
export function pageOf(object: APObject): string | null {
  for (const url of object.urls) {
    if (url instanceof URL) {
      return httpUrl(url);
    }

    if (url instanceof Link && url.mediaType === "text/html") {
      return httpUrl(url.href);
    }
  }

  return null;
}

/** Private posts must never become public here. */
export function addressing(object: APObject): "public" | "unlisted" | null {
  const isPublic = (id: URL) => id.href === PUBLIC_COLLECTION.href || id.href === "as:Public";

  if (object.toIds.some(isPublic)) {
    return "public";
  }

  if (object.ccIds.some(isPublic)) {
    return "unlisted";
  }

  return null;
}
