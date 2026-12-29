import { type Audio, Hashtag, Link, type Note } from "@fedify/vocab";
import { eq } from "drizzle-orm";

import type { App } from "../../app.ts";
import { tracks } from "../../db/schema/index.ts";
import { isUniqueViolation } from "../../lib/errors.ts";
import { cleanHtml, htmlToText, normalizeTag, slugify } from "../../lib/text.ts";
import type { TrackRow, UserRow } from "../../present/index.ts";
import { freeSlug } from "../../services/tracks/slugs.ts";
import { LICENSE_URLS } from "../objects.ts";
import { type AudioFile, audioOf } from "./audio.ts";
import type { Loaders } from "./loaders.ts";
import { addressing, imageOf, pageOf, text } from "./read.ts";

const firstLine = (value: string) =>
  value
    .split("\n")
    .find((line) => line.trim() && !/^https?:\/\/\S+$/.test(line.trim()))
    ?.trim() ?? "";

/** Saves a remote Audio, or a post with audio attached, as a track. null when it isn't one. */
export async function persistTrack(
  app: App,
  object: Audio | Note,
  owner: UserRow,
  loaders: Loaders = {},
): Promise<TrackRow | null> {
  const visibility = addressing(object);
  if (!object.id || !visibility || object.attributionId?.href !== owner.apId || !owner.domain)
    return null;
  if (object.id.host !== new URL(owner.apId ?? "").host) return null;
  const file = await audioOf(object, loaders);
  if (!file) return null;

  const values = {
    ...wordsOf(object, file),
    tags: await tagsOf(object, loaders),
    license: licenseOf(object),
    visibility,
    artwork: (await imageOf(object, "image", loaders)) ?? (await imageOf(object, "icon", loaders)),
    url: pageOf(object),
    remoteAudioUrl: file.url,
    remoteAudioType: file.type,
    updatedAt: new Date(),
  };
  const [known] = await app.db.select().from(tracks).where(eq(tracks.apId, object.id.href));
  if (known) return known.userId === owner.id ? updateTrack(app, known, values, file) : null;
  return insertTrack(app, {
    ...values,
    apId: object.id.href,
    userId: owner.id,
    state: "ready",
    durationMs: file.durationMs,
    publishedAt: new Date(Math.min(object.published?.epochMilliseconds ?? Date.now(), Date.now())),
  });
}

/** The title and description. A post has no title, so its first line or the file's name serves. */
function wordsOf(object: Audio | Note, file: AudioFile) {
  const html = cleanHtml(text(object.content ?? object.summary, 50_000));
  const plain =
    object.source?.mediaType === "text/plain"
      ? text(object.source.content, 5000)
      : htmlToText(html).slice(0, 5000);
  const title = text(object.name, 200).trim() || file.name || firstLine(plain) || "Untitled";
  return { title: title.slice(0, 200), description: plain, descriptionHtml: html };
}

async function tagsOf(object: Audio | Note, loaders: Loaders) {
  const tags = new Set<string>();
  for await (const tag of object.getTags({ ...loaders, suppressError: true })) {
    const name = tag instanceof Hashtag ? normalizeTag(tag.name?.toString() ?? "") : null;
    if (name && tags.size < 20) tags.add(name);
  }
  return [...tags];
}

function licenseOf(object: Audio | Note): TrackRow["license"] {
  const link = object.urls.find((url) => url instanceof Link && url.rel === "license");
  const href = link instanceof Link ? link.href?.href : undefined;
  const known = Object.entries(LICENSE_URLS).find(([, url]) => url === href);
  return (known?.[0] as TrackRow["license"] | undefined) ?? "all-rights-reserved";
}

async function updateTrack(
  app: App,
  known: { id: string; remoteAudioUrl: string | null },
  values: Partial<typeof tracks.$inferInsert>,
  file: AudioFile,
): Promise<TrackRow | null> {
  const newAudio = known.remoteAudioUrl !== file.url;
  const [saved] = await app.db
    .update(tracks)
    .set({ ...values, ...(newAudio ? { waveform: null, durationMs: file.durationMs } : {}) })
    .where(eq(tracks.id, known.id))
    .returning();
  if (newAudio) await queueWaveform(app, known.id);
  return saved ?? null;
}

type NewTrack = Omit<typeof tracks.$inferInsert, "slug"> & { apId: string };

async function insertTrack(app: App, values: NewTrack): Promise<TrackRow | null> {
  const { apId, title, userId } = values;
  const insert = async () => {
    const slug = await freeSlug(app.db, userId, slugify(title) ? title : "track");
    const [saved] = await app.db
      .insert(tracks)
      .values({ ...values, slug })
      .onConflictDoNothing({ target: tracks.apId })
      .returning();
    return saved ?? (await app.db.select().from(tracks).where(eq(tracks.apId, apId)))[0] ?? null;
  };
  const saved = await insert().catch((error) => {
    if (isUniqueViolation(error, "tracks_user_slug")) return insert();
    throw error;
  });
  if (saved) await queueWaveform(app, saved.id);
  return saved;
}

async function queueWaveform(app: App, trackId: string) {
  if (app.config.REMOTE_WAVEFORMS)
    await app.jobs.add("remote-waveform", { trackId }, { key: trackId });
}
