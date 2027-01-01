import { type Band, createBand } from "./instruments.ts";
import { random } from "./random.ts";
import type { Recipe, Style } from "./recipe.ts";
import { RATE, toWav } from "./wav.ts";

export type { Recipe } from "./recipe.ts";

const CHORDS = [
  [0, 3, 7, 10],
  [-4, 0, 3, 7],
  [-2, 2, 5, 9],
  [-5, -2, 2, 5],
  [0, 3, 7, 14],
  [3, 7, 10, 14],
  [-4, 0, 3, 10],
];

/** One bar of a track: where it starts, what it plays, and which part of the track it is in. */
type Bar = {
  band: Band;
  next: () => number;
  style: Style;
  root: number;
  beat: number;
  index: number;
  at: number;
  progress: number;
  chord: number[];
  intro: boolean;
  breakdown: boolean;
  drums: boolean;
};

/**
 * A small synthesizer, so the demo has real music without shipping or
 * downloading any. The same recipe always gives the same track.
 */
export function render({ style, bpm, root, seconds, seed }: Recipe): Buffer {
  const next = random(seed);
  const pick = <T>(items: T[]) => items[Math.floor(next() * items.length)] as T;
  const length = Math.floor(seconds * RATE);
  const band = createBand(length, next);
  const beat = (60 / bpm) * RATE;
  const bars = Math.ceil(length / (beat * 4));

  const progression = [pick(CHORDS), pick(CHORDS), pick(CHORDS), pick(CHORDS)];
  const melody = Array.from({ length: 16 }, () => (next() < 0.55 ? Math.floor(next() * 4) : -1));

  for (let index = 0; index < bars; index++) {
    const progress = index / bars;
    const intro = progress < 0.12;
    const breakdown = progress > 0.5 && progress < 0.62;
    const outro = progress > 0.9;
    const bar: Bar = {
      ...{ band, next, style, root, beat, index, progress, intro, breakdown },
      at: index * beat * 4,
      chord: progression[Math.floor(index / (style === "ambient" ? 2 : 1)) % 4] ?? [0],
      drums: style !== "ambient" && !breakdown && !outro && !(intro && style !== "techno"),
    };

    playChord(bar);

    for (let step = 0; step < 16; step++) {
      const swing = style === "lofi" && step % 2 ? 0.14 : 0;
      const time = bar.at + ((step + swing) * beat) / 4;

      playMelody(bar, step, time, melody[(step + (index % 4 === 3 ? 5 : 0)) % 16] ?? -1);

      if (bar.drums) {
        playRhythm(bar, step, time);
      }
    }
  }

  return toWav(band.left, band.right);
}

function playChord({ band, style, root, beat, index, at, progress, chord, breakdown }: Bar) {
  const ambient = style === "ambient";

  // Ambient chords last two bars and swell.
  if (ambient && index % 2 !== 0) {
    return;
  }

  for (const [i, note] of chord.entries()) {
    band.pad({
      at,
      duration: beat * 4 * (ambient ? 2.6 : 1.05),
      note: root + note + 12,
      level: ambient ? 0.035 + 0.03 * Math.sin(progress * Math.PI * 5) ** 2 : 0.035,
      bright: breakdown ? 0.7 : 0.35,
      pan: (i - 1.5) / 2.5,
    });
  }
}

function playMelody(bar: Bar, step: number, time: number, degree: number) {
  const { band, style, root, beat, progress, chord, intro } = bar;

  if (degree < 0 || intro || (style === "techno" && progress <= 0.3)) {
    return;
  }

  const level = style === "ambient" ? 0.07 : 0.11;
  const note = root + (chord[degree] ?? 0) + 24;
  const onLeft = step % 4 < 2;

  band.pluck(time, note, level, onLeft ? -0.4 : 0.4);
  // The echo comes from the other side.
  band.pluck(time + beat * 0.75, note, level * 0.4, onLeft ? 0.6 : -0.6);
}

function playRhythm({ band, next, style, root, beat, chord }: Bar, step: number, time: number) {
  if (hasKick(style, step)) {
    band.kick(time, 0.75);
  }

  // Snare.
  if (style !== "techno" && step % 8 === 4) {
    band.noise(time, 0.22, 16, 0.05);
  }

  // Hat.
  if (style === "house" ? step % 4 === 2 : step % 2 === 0) {
    band.noise(time, 0.09, 60, 0.25);
  }

  if (style === "techno" && next() < 0.3) {
    band.noise(time, 0.05, 90, -0.4);
  }

  if (hasBass(style, step)) {
    band.bass(time, beat * (style === "lofi" ? 1.6 : 0.24), root + (chord[0] ?? 0) - 12, 0.24);
  }
}

const hasKick = (style: Style, step: number) =>
  style === "lofi" ? [0, 7, 10].includes(step) : step % 4 === 0;

function hasBass(style: Style, step: number) {
  if (style === "house") {
    return step % 4 !== 0;
  }

  return style === "techno" ? step % 4 === 2 : step % 8 === 0;
}
