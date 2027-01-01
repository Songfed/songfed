const HEADER = 44;
const PEAKS = 500;

/** Mono, 16 bits. `loudest` is the sample that becomes nearly full volume. */
export function encodeWav(samples: Float32Array, loudest: number, rate: number): Buffer {
  const bytes = samples.length * 2;
  const wav = Buffer.alloc(HEADER + bytes);

  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + bytes, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(bytes, 40);
  samples.forEach((sample, i) =>
    wav.writeInt16LE(Math.round((sample / loudest) * 26000), HEADER + i * 2),
  );

  return wav;
}

/** The loudest moment of each of 500 equal parts, from 0 to 100. */
export function peaksOf(samples: Float32Array, loudest: number): number[] {
  const peaks = new Float32Array(PEAKS);

  samples.forEach((sample, i) => {
    const part = Math.floor((i * PEAKS) / samples.length);

    peaks[part] = Math.max(peaks[part]!, Math.abs(sample / loudest));
  });

  return Array.from(peaks, (v) => Math.round(v * 100));
}
