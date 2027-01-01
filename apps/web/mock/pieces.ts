import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { compose, type Piece } from "./audio.ts";
import { sound } from "./data/tracks.ts";

const cache = join(tmpdir(), "mock-audio-v2");

mkdirSync(cache, { recursive: true });
const pieces = new Map<number, Piece>();

/** The audio of one track. Made once, then kept on disk, because it takes a while. */
export function piece(i: number): Piece {
  let p = pieces.get(i);

  if (!p) {
    const file = join(cache, `${i}.wav`);
    const meta = join(cache, `${i}.json`);

    if (existsSync(file) && existsSync(meta)) {
      p = {
        wav: readFileSync(file),
        ...(JSON.parse(readFileSync(meta, "utf8")) as { peaks: number[]; durationMs: number }),
      };
    } else {
      const [style, secs] = sound[i]!;

      p = compose(i + 1, secs, style);
      writeFileSync(file, p.wav);
      writeFileSync(meta, JSON.stringify({ peaks: p.peaks, durationMs: p.durationMs }));
    }

    pieces.set(i, p);
  }

  return p;
}
