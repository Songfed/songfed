export const RATE = 44_100;

/** A 16-bit stereo WAV file, with a two second fade at the end. */
export function toWav(left: Float32Array, right: Float32Array): Buffer {
  const { length } = left;
  const wav = Buffer.alloc(44 + length * 4);

  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + length * 4, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(RATE, 24);
  wav.writeUInt32LE(RATE * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(length * 4, 40);

  const fade = RATE * 2;

  for (let i = 0; i < length; i++) {
    const gain = Math.min(1, (length - i) / fade) * 0.9;

    wav.writeInt16LE(Math.round(Math.tanh((left[i] ?? 0) * gain) * 32_000), 44 + i * 4);
    wav.writeInt16LE(Math.round(Math.tanh((right[i] ?? 0) * gain) * 32_000), 46 + i * 4);
  }

  return wav;
}
