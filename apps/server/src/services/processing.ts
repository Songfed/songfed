import { mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import brand from "@app/brand";
import { and, eq, isNull } from "drizzle-orm";

import type { App } from "../app.ts";
import { tracks } from "../db/schema/index.ts";
import { randomToken } from "../lib/crypto.ts";
import { downloadRemote } from "../lib/safe-fetch.ts";
import { analyze, extractCover, MediaError, probe, transcodeToMp3 } from "../media/ffmpeg.ts";
import { storeImage } from "./files.ts";
import { publishIfReady } from "./tracks/edit.ts";

const MAX_REMOTE_BYTES = 200 * 1024 * 1024;

const TEMP_PREFIX = `${brand.slug}-audio-`;

/** Removes what a killed process left behind. */
export async function deleteOldTempDirs(maxAgeMs = 24 * 3_600_000) {
  for (const name of await readdir(tmpdir())) {
    if (!name.startsWith(TEMP_PREFIX)) {
      continue;
    }

    const path = join(tmpdir(), name);
    const info = await stat(path).catch(() => null);

    if (info && Date.now() - info.mtimeMs > maxAgeMs) {
      await rm(path, { recursive: true, force: true });
    }
  }
}

export async function withTempDir<T>(work: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), TEMP_PREFIX));

  try {
    return await work(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Turns an upload into a streamable MP3 with a waveform, then publishes it if it should be. */
export async function processTrack(app: App, trackId: string) {
  const [track] = await app.db.select().from(tracks).where(eq(tracks.id, trackId));

  if (!track?.originalKey) {
    return;
  }

  // An earlier try stopped after saving the audio, and before publishing.
  if (track.state === "ready") {
    await publishIfReady(app, trackId);

    return;
  }

  const { originalKey } = track;

  try {
    await withTempDir(async (dir) => {
      const input = join(dir, "input");
      const output = join(dir, "output.mp3");

      await app.storage.download(originalKey, input);
      const info = await probe(app.config, input);

      await transcodeToMp3(app.config, input, output);
      const { durationMs, waveform } = await analyze(app.config, output);

      let artwork: string | null = null;

      if (info.hasCover) {
        const cover = join(dir, "cover.png");

        // A broken cover should not fail the track.
        artwork = await extractCover(app.config, input, cover)
          .then(() => storeImage(app, "artwork", cover))
          .catch(() => null);
      }

      const streamKey = originalKey.replace(/[^/]+$/, `stream-${randomToken(6)}.mp3`);

      await app.storage.putFile(streamKey, output, "audio/mpeg");
      const { size } = await stat(output);
      const [saved] = await app.db
        .update(tracks)
        .set({
          state: "ready",
          processingError: null,
          durationMs,
          waveform,
          streamKey,
          bytes: track.bytes + size,
          updatedAt: new Date(),
        })
        .where(and(eq(tracks.id, trackId), eq(tracks.state, "processing")))
        .returning({ artwork: tracks.artwork });
      const unused: string[] = [];

      // Deleted meanwhile.
      if (!saved) {
        unused.push(streamKey);
      }

      if (artwork) {
        // The owner may have picked artwork while this ran.
        const [used] = await app.db
          .update(tracks)
          .set({ artwork })
          .where(and(eq(tracks.id, trackId), isNull(tracks.artwork)))
          .returning({ id: tracks.id });

        if (!used) {
          unused.push(artwork);
        }
      }

      if (unused.length > 0) {
        await app.jobs.add("delete-files", { keys: unused });
      }
    });
  } catch (error) {
    // Storage or database trouble: try again.
    if (!(error instanceof MediaError)) {
      throw error;
    }

    app.log.warn({ err: error, trackId }, "could not process a track");
    await failTrack(app, trackId, "damaged");

    return;
  }

  await publishIfReady(app, trackId);
}

/** Ends "processing" when it won't finish, so that the owner isn't left waiting. */
export async function failTrack(
  app: App,
  trackId: string,
  problem: "damaged" | "failed" = "failed",
) {
  await app.db
    .update(tracks)
    .set({ state: "failed", processingError: problem })
    .where(and(eq(tracks.id, trackId), eq(tracks.state, "processing")));
}

/** Draws the waveform of a remote track from one download, which is not kept. */
export async function drawRemoteWaveform(app: App, trackId: string) {
  const [track] = await app.db.select().from(tracks).where(eq(tracks.id, trackId));

  if (!track?.remoteAudioUrl || track.waveform) {
    return;
  }

  const { remoteAudioUrl } = track;

  await withTempDir(async (dir) => {
    const input = join(dir, "input");

    await downloadRemote(app.config, remoteAudioUrl, input, MAX_REMOTE_BYTES);
    const { durationMs, waveform } = await analyze(app.config, input);
    const [saved] = await app.db
      .update(tracks)
      .set({ waveform, durationMs })
      .where(and(eq(tracks.id, trackId), eq(tracks.remoteAudioUrl, remoteAudioUrl)))
      .returning({ id: tracks.id });

    // The track got other audio meanwhile. The next attempt draws that.
    if (!saved) {
      throw new Error("The track changed while its waveform was drawn");
    }
  });
}
