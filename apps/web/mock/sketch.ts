/** Samples per second. */
export const RATE = 16_000;

/** Five-note scales, in half tones above the root. */
const scales = [
  [0, 3, 5, 7, 10],
  [0, 2, 4, 7, 9],
  [0, 2, 3, 7, 8],
  [0, 1, 5, 7, 8],
];

interface Note {
  /** Start and length, in samples. */
  at: number;
  length: number;
  /** In hertz. */
  pitch: number;
  gain: number;
  attack: number;
  /** How loud each multiple of the pitch is. */
  harmonics: number[];
}

/** An empty recording with a key and a tempo, and ways to play into it. */
export class Sketch {
  readonly random: () => number;
  readonly samples: Float32Array;
  /** Length of one beat, in samples. */
  readonly beat: number;
  private scale: number[];
  private base: number;

  constructor(random: () => number, seconds: number, fast: boolean) {
    this.random = random;
    this.samples = new Float32Array(seconds * RATE);
    this.scale = scales[Math.floor(random() * scales.length)]!;
    this.base = 55 * 2 ** (Math.floor(random() * 7) / 12);
    const bpm = fast ? 112 + random() * 26 : 66 + random() * 30;

    this.beat = (60 / bpm) * RATE;
  }

  pitch(degree: number, octave: number) {
    return this.base * 2 ** (octave + this.scale[((degree % 5) + 5) % 5]! / 12);
  }

  note({ at, length, pitch, gain, attack, harmonics }: Note) {
    const end = Math.min(this.samples.length, Math.floor(at + length));

    for (let i = Math.max(0, Math.floor(at)); i < end; i++) {
      const t = i - at;
      const envelope = Math.min(1, t / attack) * Math.exp((-3.2 * t) / length) * (1 - t / length);
      let sum = 0;

      for (let h = 0; h < harmonics.length; h++) {
        if (pitch * (h + 1) < RATE / 2) {
          sum += harmonics[h]! * Math.sin((2 * Math.PI * pitch * (h + 1) * t) / RATE);
        }
      }

      this.samples[i]! += sum * envelope * gain;
    }
  }

  /** A short sound that is given sample by sample, such as a drum. */
  hit(at: number, seconds: number, sound: (i: number) => number) {
    for (let i = 0; i < seconds * RATE && at + i < this.samples.length; i++) {
      this.samples[Math.floor(at + i)]! += sound(i);
    }
  }
}

/** Sections of 8 beats with their own level, so waveforms have a shape. */
export function arrangement(length: number, beat: number, random: () => number) {
  const section = beat * 8;
  const count = Math.ceil(length / section) + 1;
  const levels = Array.from({ length: count }, (_, i) => {
    const edge = i === 0 || i >= count - 2 ? 0.35 : 1;

    return edge * (random() < 0.22 ? 0.3 + random() * 0.2 : 0.65 + random() * 0.35);
  });

  return (i: number) => {
    const place = i / section;
    const index = Math.floor(place);
    const blend = Math.min(1, (place - index) * 6);

    return (levels[Math.max(0, index - 1)] ?? 0) * (1 - blend) + (levels[index] ?? 0) * blend;
  };
}
