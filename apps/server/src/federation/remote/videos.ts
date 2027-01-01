import { Group, type Object as APObject, Video } from "@fedify/vocab";

import type { App } from "../../app.ts";
import { httpUrl } from "../../lib/text.ts";
import type { TrackRow, UserRow } from "../../present/index.ts";
import { createContext } from "../objects.ts";
import type { AudioFile } from "./audio.ts";
import { failedStatus, type Loaders } from "./loaders.ts";
import { actorById } from "./people.ts";

/**
 * PeerTube's videos become tracks that play only the sound. Its files are links inside
 * links, with facts that Fedify doesn't keep, so this reads the JSON itself.
 */
type FileLink = {
  mediaType?: unknown;
  href?: unknown;
  height?: unknown;
  size?: unknown;
  attachment?: unknown;
  tag?: unknown;
};

const list = <T>(value: unknown): T[] =>
  [value ?? []].flat().filter((item) => typeof item === "object" && item !== null) as T[];

/** A track made from a video. Its type stays "video/…", also when the file has only sound. */
export const isFromVideo = (track: Pick<TrackRow, "remoteAudioType">) =>
  track.remoteAudioType?.startsWith("video/") ?? false;

export async function soundOf(video: Video, loaders: Loaders): Promise<AudioFile | null> {
  const id = video.id?.href;

  if (!id || !loaders.documentLoader) {
    return null;
  }

  let json: Record<string, unknown>;

  try {
    json = (await loaders.documentLoader(id)).document as Record<string, unknown>;
  } catch (error) {
    // Other trouble is temporary, and must not look like a video without sound.
    if ([401, 403, 404, 410].includes(failedStatus(error))) {
      return null;
    }

    throw error;
  }

  if (json.id !== id) {
    return null;
  }

  const file = pickFile(json.url);
  const ms = video.duration?.total({ unit: "millisecond", relativeTo: "2000-01-01" }) ?? 0;

  return (
    file && {
      ...file,
      name: null,
      durationMs: ms > 0 && ms < 2 ** 31 ? Math.round(ms) : null,
      license: LICENSES[String(list<{ identifier?: unknown }>(json.licence)[0]?.identifier)],
    }
  );
}

/** The file with only sound, or else the smallest one that has sound. */
export function pickFile(links: unknown): { url: string; type: string } | null {
  const files = list<FileLink>(links)
    .flatMap((link) => [link, ...list<FileLink>(link.tag)])
    .flatMap((link) => {
      const [, format] = /^(?:audio|video)\/([\w.+-]+)$/.exec(String(link.mediaType)) ?? [];
      const url = typeof link.href === "string" ? httpUrl(link.href) : null;

      if (!format || !url) {
        return [];
      }

      const facts = list<{ name?: unknown; value?: unknown }>(link.attachment);
      const values = (name: string) =>
        facts.filter((fact) => fact.name === name).map((fact) => fact.value);
      const codecs = values("ffprobe_codec_type");

      return {
        url,
        type: `video/${format}`,
        size: typeof link.size === "number" ? link.size : Infinity,
        onlySound: link.height === 0 || (codecs.includes("audio") && !codecs.includes("video")),
        // Older versions don't say what is inside. There, every file has the sound too.
        hasSound: codecs.length === 0 || codecs.includes("audio"),
      };
    })
    .filter((file) => file.hasSound)
    .sort((a, b) => Number(b.onlySound) - Number(a.onlySound) || a.size - b.size);
  const [best] = files;

  return best ? { url: best.url, type: best.type } : null;
}

/** PeerTube's numbers for licenses. */
const LICENSES: Record<string, TrackRow["license"]> = {
  1: "cc-by",
  2: "cc-by-sa",
  3: "cc-by-nd",
  4: "cc-by-nc",
  5: "cc-by-nc-sa",
  6: "cc-by-nc-nd",
  7: "cc0",
};

/** Whose track it is. A video names an account and a channel; people follow the channel. */
export async function ownerOf(
  app: App,
  object: APObject,
  loaders: Loaders,
): Promise<UserRow | null> {
  if (object instanceof Video) {
    for await (const author of object.getAttributions({ ...loaders, suppressError: true })) {
      if (!(author instanceof Group) || !author.id) {
        continue;
      }

      const { id } = author;

      // The video holds only the channel's id and type.
      return actorById(app, id, () => createContext(app).lookupObject(id, loaders), loaders);
    }
  }

  return actorById(app, object.attributionId, () => object.getAttribution(loaders), loaders);
}
