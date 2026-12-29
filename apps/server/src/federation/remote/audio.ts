import { type Audio, Document, Link, type Note } from "@fedify/vocab";
import type { Temporal } from "temporal-polyfill";

import { httpUrl } from "../../lib/text.ts";
import type { Loaders } from "./loaders.ts";
import { text } from "./read.ts";

export type AudioFile = {
  url: string;
  type: string;
  name: string | null;
  durationMs: number | null;
};

const toMs = (duration: Temporal.Duration | null) => {
  if (!duration) return null;
  try {
    const ms = Math.round(duration.total({ unit: "millisecond", relativeTo: "2000-01-01" }));
    return ms > 0 && ms < 2 ** 31 ? ms : null;
  } catch {
    return null;
  }
};

export async function audioOf(object: Audio | Note, loaders: Loaders): Promise<AudioFile | null> {
  for (const link of object.urls) {
    if (link instanceof Link && link.mediaType?.startsWith("audio/")) {
      const url = httpUrl(link.href);
      if (url) return { url, type: link.mediaType, name: null, durationMs: toMs(object.duration) };
    }
  }
  for await (const attachment of object.getAttachments({ ...loaders, suppressError: true })) {
    if (!(attachment instanceof Document) || !attachment.mediaType?.startsWith("audio/")) continue;
    const url = httpUrl(attachment.url instanceof Link ? attachment.url.href : attachment.url);
    if (url) {
      return {
        url,
        type: attachment.mediaType,
        name: text(attachment.name, 200) || null,
        durationMs: toMs(attachment.duration) ?? toMs(object.duration),
      };
    }
  }
  return null;
}
