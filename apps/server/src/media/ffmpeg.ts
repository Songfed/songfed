import { spawn } from "node:child_process";

import type { Config } from "../config.ts";

export const WAVEFORM_PEAKS = 500;
const PEAK_RATE = 8000;

/**
 * Uploads are untrusted. Without this list, a crafted playlist file could make
 * ffmpeg open other local files or URLs.
 */
const SAFE_INPUT = [
  "-protocol_whitelist",
  "file,pipe",
  "-format_whitelist",
  "mp3,wav,w64,flac,ogg,aac,mov,aiff,matroska,caf",
];

export class MediaError extends Error {}

function run(
  command: string,
  args: string[],
  { timeoutMs, onData }: { timeoutMs: number; onData?: (chunk: Buffer) => void },
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    const output: Buffer[] = [];
    let errors = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);

    child.stdout.on("data", onData ?? ((chunk: Buffer) => output.push(chunk)));
    child.stderr.on("data", (chunk: Buffer) => {
      errors = (errors + chunk).slice(-2000);
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);

      if (code === 0) {
        resolve(Buffer.concat(output).toString());
      } else {
        reject(
          new MediaError(
            signal ? `${command} was stopped (${signal})` : errors.trim() || `${command} failed`,
          ),
        );
      }
    });
  });
}

export type Probe = {
  durationMs: number;
  title: string | null;
  genre: string | null;
  hasCover: boolean;
};

export async function probe(config: Config, path: string): Promise<Probe> {
  const json = await run(
    config.FFPROBE_PATH,
    ["-v", "error", ...SAFE_INPUT, "-of", "json", "-show_format", "-show_streams", path],
    { timeoutMs: 60_000 },
  );
  const { streams = [], format = {} } = JSON.parse(json) as {
    streams?: { codec_type?: string; duration?: string; tags?: Record<string, string> }[];
    format?: { duration?: string; tags?: Record<string, string> };
  };
  const audio = streams.find((stream) => stream.codec_type === "audio");

  if (!audio) {
    throw new MediaError("There is no audio in this file.");
  }

  // Ogg keeps its tags on the stream. Tag names vary in case.
  const tags = Object.fromEntries(
    Object.entries({ ...audio.tags, ...format.tags }).map(([name, value]) => [
      name.toLowerCase(),
      value.replaceAll("\0", "").trim(),
    ]),
  );

  return {
    durationMs: Math.round(Number(format.duration ?? audio.duration ?? 0) * 1000) || 0,
    title: tags.title || null,
    genre: tags.genre || null,
    hasCover: streams.some((stream) => stream.codec_type === "video"),
  };
}

export async function transcodeToMp3(config: Config, input: string, output: string) {
  await run(
    config.FFMPEG_PATH,
    [
      "-v",
      "error",
      "-nostdin",
      "-y",
      ...SAFE_INPUT,
      "-i",
      input,
      "-map",
      "0:a:0",
      "-vn",
      "-sn",
      "-dn",
      "-map_metadata",
      "-1",
      "-t",
      String(config.MAX_TRACK_SECONDS),
      "-c:a",
      "libmp3lame",
      "-b:a",
      "192k",
      "-ar",
      "44100",
      "-ac",
      "2",
      "-f",
      "mp3",
      output,
    ],
    { timeoutMs: 60 * 60_000 },
  );
}

export async function extractCover(config: Config, input: string, output: string) {
  await run(
    config.FFMPEG_PATH,
    [
      "-v",
      "error",
      "-nostdin",
      "-y",
      ...SAFE_INPUT,
      "-i",
      input,
      "-map",
      "0:v:0",
      "-frames:v",
      "1",
      "-f",
      "image2",
      "-c:v",
      "png",
      output,
    ],
    { timeoutMs: 60_000 },
  );
}

/** Decodes the file once and returns its peaks (0 to 100) and exact duration. */
export async function analyze(config: Config, path: string) {
  // One peak per 10 ms first, because the length is only known at the end.
  const perBlock = PEAK_RATE / 100;
  const blocks: number[] = [];
  let samples = 0;
  let peak = 0;
  let odd: Buffer | null = null;

  await run(
    config.FFMPEG_PATH,
    [
      "-v",
      "error",
      "-nostdin",
      ...SAFE_INPUT,
      "-i",
      path,
      "-map",
      "0:a:0",
      "-t",
      String(config.MAX_TRACK_SECONDS),
      "-ac",
      "1",
      "-ar",
      String(PEAK_RATE),
      "-f",
      "s16le",
      "pipe:1",
    ],
    {
      timeoutMs: 30 * 60_000,
      onData: (part) => {
        const chunk = odd ? Buffer.concat([odd, part]) : part;

        odd = chunk.length % 2 ? chunk.subarray(-1) : null;

        for (let i = 0; i + 1 < chunk.length; i += 2) {
          peak = Math.max(peak, Math.abs(chunk.readInt16LE(i)));

          if (++samples % perBlock === 0) {
            blocks.push(peak);
            peak = 0;
          }
        }
      },
    },
  );

  if (samples === 0) {
    throw new MediaError("There is no audio in this file.");
  }

  if (peak > 0 || blocks.length === 0) {
    blocks.push(peak);
  }

  return { durationMs: Math.round((samples / PEAK_RATE) * 1000), waveform: toWaveform(blocks) };
}

export function toWaveform(blocks: number[], count = WAVEFORM_PEAKS): number[] {
  const averages = Array.from({ length: count }, (_, i) => {
    const from = Math.floor((i * blocks.length) / count);
    const to = Math.max(from + 1, Math.floor(((i + 1) * blocks.length) / count));
    // The mean of short peaks shows dynamics better than the loudest one.
    let sum = 0;

    for (let j = from; j < to; j++) {
      sum += blocks[j] ?? 0;
    }

    return sum / (to - from);
  });
  const loudest = Math.max(...averages);

  return averages.map((value) => (loudest > 0 ? Math.round((value / loudest) * 100) : 0));
}
