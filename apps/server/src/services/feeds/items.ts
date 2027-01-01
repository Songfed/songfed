import type { App } from "../../app.ts";
import { imageUrl, trackPath, type TrackWithUser } from "../../present/index.ts";
import type { Item } from "./rss.ts";

const MAX_KNOWN_SIZES = 10_000;
/** File sizes by storage key. A key always names the same file, so they never change. */
const knownSizes = new Map<string, number>();

async function sizeOf(app: App, key: string) {
  const known = knownSizes.get(key);

  if (known !== undefined) {
    return known;
  }

  const size = await app.storage.size(key);

  if (size === null) {
    return null;
  }

  if (knownSizes.size >= MAX_KNOWN_SIZES) {
    knownSizes.clear();
  }

  knownSizes.set(key, size);

  return size;
}

async function findAudio(app: App, { track, user }: TrackWithUser): Promise<Item["audio"] | null> {
  if (user.domain !== null) {
    if (!track.remoteAudioUrl) {
      return null;
    }

    // 0 is what RSS asks for when the size is unknown.
    return {
      url: track.remoteAudioUrl,
      type: track.remoteAudioType ?? "audio/mpeg",
      bytes: 0,
    };
  }

  const bytes = track.streamKey ? await sizeOf(app, track.streamKey) : null;

  if (bytes === null) {
    return null;
  }

  const url = `${app.config.origin}/media/tracks/${track.id}/audio.mp3`;

  return { url, type: "audio/mpeg", bytes };
}

async function toItem(app: App, row: TrackWithUser): Promise<Item[]> {
  const { track, user } = row;
  const audio = await findAudio(app, row);

  if (!audio) {
    return [];
  }

  const { origin } = app.config;
  const page = `${origin}${trackPath(user, track.slug)}`;

  return [
    {
      id: track.apId ?? `${origin}/ap/tracks/${track.id}`,
      title: track.title,
      author: user.displayName || user.username,
      link: user.domain === null ? page : (track.url ?? track.apId ?? page),
      html: track.descriptionHtml,
      image: imageUrl(app.config, track.artwork),
      audio,
      durationMs: track.durationMs,
      publishedAt: track.publishedAt ?? track.createdAt,
      categories: [...(track.genre ? [track.genre] : []), ...track.tags],
    },
  ];
}

/** Leaves out tracks whose file is gone. */
export const toItems = async (app: App, rows: TrackWithUser[]) =>
  (await Promise.all(rows.map((row) => toItem(app, row)))).flat();
