/**
 * Synthesises short original pieces so the mock has real sound with a real waveform.
 * Nothing here is sampled or downloaded. Seeded, so every run makes the same audio.
 */
import { seededRandom } from "./random.ts";
import { arrangement, RATE, Sketch } from "./sketch.ts";
import { encodeWav, peaksOf } from "./wav.ts";

export interface Piece {
  wav: Buffer;
  peaks: number[];
  durationMs: number;
}

export type Style = "drift" | "beat" | "pluck" | "voice" | "noise";

/** Where in the piece one beat is: its place in samples, its number, and the bar's root note. */
interface Beat {
  at: number;
  index: number;
  root: number;
}

function drift(s: Sketch, { at, index, root }: Beat) {
  const { beat, random } = s;

  if (index % 4 === 0) {
    for (const degree of [0, 2, 4]) {
      s.note({
        at,
        length: beat * 6,
        pitch: s.pitch(root + degree, 2) * (1 + (random() - 0.5) * 0.004),
        gain: 0.2,
        attack: beat,
        harmonics: [1, 0.35, 0.18],
      });
    }
  }

  if (random() < 0.35) {
    s.note({
      at: at + (random() < 0.5 ? beat / 2 : 0),
      length: beat * 3,
      pitch: s.pitch(Math.floor(random() * 5), 3),
      gain: 0.22,
      attack: 200,
      harmonics: [1, 0.1, 0.3],
    });
  }
}

function pluck(s: Sketch, { at, root }: Beat) {
  const { beat, random } = s;

  for (let k = 0; k < 2; k++) {
    if (random() < 0.8) {
      s.note({
        at: at + (k * beat) / 2,
        length: beat * 1.6,
        pitch: s.pitch(root + Math.floor(random() * 5), 2 + Math.floor(random() * 2)),
        gain: 0.34,
        attack: 40,
        harmonics: [1, 0.5, 0.33, 0.2, 0.1],
      });
    }
  }
}

function drumsAndBass(s: Sketch, { at, index, root }: Beat) {
  const { beat, random } = s;
  const kick = (i: number) =>
    0.75 * Math.sin(2 * Math.PI * (48 + 90 * Math.exp(-i / 350)) * (i / RATE)) * Math.exp(-i / 900);
  const noise = (gain: number, decay: number) => (i: number) =>
    (random() - 0.5) * gain * Math.exp(-i / decay);

  s.hit(at, 0.22, kick);
  s.hit(at + beat / 2, 0.05, noise(0.35, 160));

  if (index % 2) {
    s.hit(at, 0.16, noise(0.5, 700));
  }

  for (let k = 0; k < 4; k++) {
    if (random() < 0.6) {
      s.note({
        at: at + (k * beat) / 4,
        length: beat * 0.4,
        pitch: s.pitch(root + (k % 3), 1),
        gain: 0.3,
        attack: 30,
        harmonics: [1, 0.6, 0.4, 0.25],
      });
    }
  }
}

function voice(s: Sketch, { at }: Beat) {
  const { beat, random } = s;

  for (let k = 0; k < 3; k++) {
    if (random() < 0.72) {
      s.note({
        pitch: 110 + random() * 60,
        at: at + (k * beat) / 3,
        length: beat * (0.2 + random() * 0.3),
        gain: 0.3 + random() * 0.3,
        attack: 300,
        harmonics: [0.6, 1, 0.7, 0.5, 0.3, 0.2],
      });
    }
  }
}

const instruments: Record<Exclude<Style, "noise">, (s: Sketch, beat: Beat) => void> = {
  drift,
  pluck,
  voice,
  beat: drumsAndBass,
};

/** Wind-like noise that slowly opens and closes. */
function fillWithNoise({ samples, random }: Sketch) {
  let low = 0;

  for (let i = 0; i < samples.length; i++) {
    low += (random() - 0.5 - low) * (0.04 + 0.03 * Math.sin(i / RATE / 3));
    samples[i] = low * 3.2 * (0.7 + 0.3 * Math.sin(i / RATE / 1.7));
  }
}

export function compose(seed: number, seconds: number, style: Style): Piece {
  const sketch = new Sketch(seededRandom(seed * 7919 + 13), seconds, style === "beat");
  const { samples, beat, random } = sketch;
  const level = arrangement(samples.length, beat, random);

  if (style === "noise") {
    fillWithNoise(sketch);
  } else {
    for (let index = 0; index < Math.floor(samples.length / beat); index++) {
      const root = [0, 3, 1, 4][Math.floor(index / 4) % 4]!;

      instruments[style](sketch, { at: index * beat, index, root });
    }
  }

  let loudest = 0.001;

  for (let i = 0; i < samples.length; i++) {
    samples[i]! *= level(i);
    loudest = Math.max(loudest, Math.abs(samples[i]!));
  }

  return {
    wav: encodeWav(samples, loudest, RATE),
    peaks: peaksOf(samples, loudest),
    durationMs: seconds * 1000,
  };
}
