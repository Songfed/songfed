/** Resample peaks to exactly `bars` values, keeping the loudest sample in each bucket. */
export function resample(peaks: readonly number[], bars: number): number[] {
  if (bars <= 0) {
    return [];
  }

  if (!peaks.length) {
    return Array.from({ length: bars }, () => 0);
  }

  const out = new Array<number>(bars);

  for (let i = 0; i < bars; i++) {
    const from = Math.floor((i * peaks.length) / bars);
    const to = Math.max(from + 1, Math.floor(((i + 1) * peaks.length) / bars));
    let max = 0;

    for (let j = from; j < to; j++) {
      max = Math.max(max, peaks[j] ?? 0);
    }

    out[i] = Math.min(1, Math.max(0, max));
  }

  return out;
}
