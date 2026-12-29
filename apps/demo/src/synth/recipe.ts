export type Style = "house" | "techno" | "ambient" | "lofi";

export type Recipe = {
  style: Style;
  bpm: number;
  /** MIDI note of the key. */
  root: number;
  seconds: number;
  seed: number;
};
