import { RATE } from "./wav.ts";

const TURN = 2 * Math.PI;
const hz = (note: number) => 440 * 2 ** ((note - 69) / 12);

export type Pad = {
  at: number;
  duration: number;
  note: number;
  level: number;
  bright: number;
  pan: number;
};

/** The instruments, all playing onto one pair of channels. Times are in samples. */
export function createBand(length: number, next: () => number) {
  const left = new Float32Array(length);
  const right = new Float32Array(length);

  /** Adds a sound of `duration` samples; `sound` gets seconds and progress. */
  const add = (
    at: number,
    duration: number,
    pan: number,
    sound: (t: number, p: number) => number,
  ) => {
    const start = Math.floor(at);
    const end = Math.min(length, Math.floor(at + duration));

    for (let i = Math.max(0, start); i < end; i++) {
      const value = sound((i - start) / RATE, (i - start) / duration);

      left[i] = (left[i] ?? 0) + value * (1 - Math.max(0, pan));
      right[i] = (right[i] ?? 0) + value * (1 + Math.min(0, pan));
    }
  };

  const pad = ({ at, duration, note, level, bright, pan }: Pad) => {
    const f = hz(note);

    add(at, duration, pan, (t, p) => {
      const envelope = Math.min(1, p * 5, (1 - p) * 5);
      let sum = 0;

      for (let h = 1; h <= 5; h++) {
        // Two voices, slightly out of tune with each other.
        const voices = Math.sin(TURN * f * h * 1.002 * t) + Math.sin(TURN * f * h * 0.998 * t);

        sum += voices * (bright ** (h - 1) / h);
      }

      return sum * envelope * level;
    });
  };

  const pluck = (at: number, note: number, level: number, pan: number) => {
    const f = hz(note);

    add(at, RATE * 0.6, pan, (t) => {
      const wobble = 2.2 * Math.exp(-t * 14) * Math.sin(TURN * f * 2 * t);

      return Math.sin(TURN * f * t + wobble) * Math.exp(-t * 7) * level;
    });
  };

  const kick = (at: number, level: number) =>
    add(at, RATE * 0.35, 0, (t) => {
      const drop = (9 * (1 - Math.exp(-t * 32))) / 2;

      return Math.sin(TURN * (48 * t + drop)) * Math.exp(-t * 9) * level;
    });

  const noise = (at: number, level: number, decay: number, pan: number) => {
    let last = 0;

    add(at, (RATE * 6) / decay, pan, (t) => {
      const white = next() * 2 - 1;
      const high = white - last;

      last = white;

      return high * Math.exp(-t * decay) * level;
    });
  };

  const bass = (at: number, duration: number, note: number, level: number) => {
    const f = hz(note);

    add(at, duration, 0, (t, p) => {
      const tone = Math.tanh(1.8 * Math.sin(TURN * f * t) + 0.5 * Math.sin(2 * TURN * f * t));

      return tone * Math.min(1, t * 200, (1 - p) * 12) * level;
    });
  };

  return { left, right, pad, pluck, kick, noise, bass };
}

export type Band = ReturnType<typeof createBand>;
