import { resample } from "~/lib/peaks";

const easeOut = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 4;

const BAR = 2;
const STEP = 3;

/**
 * Colours come from CSS so themes work: `color` is the unplayed bar, `border-top-color`
 * its reflection, `outline-color` the played bar and `text-decoration-color` its reflection.
 */
export function draw(
  canvas: HTMLCanvasElement,
  peaks: number[],
  progress: number,
  hover: number | null,
  rise = 1,
) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;

  if (!w || !h) {
    return;
  }

  const dpr = Math.min(2, window.devicePixelRatio || 1);

  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }

  const ctx = canvas.getContext("2d");

  if (!ctx) {
    return;
  }

  const css = getComputedStyle(canvas);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const bars = Math.floor((w + STEP - BAR) / STEP);
  const values = resample(peaks, bars);
  const top = Math.round(h * 0.7);
  const low = h - top - 1;
  const played = progress * bars;
  const hovered = hover === null ? null : hover * bars;

  for (let i = 0; i < bars; i++) {
    // Each bar starts a little after the one before it.
    const v = rise < 1 ? values[i]! * easeOut(rise * 1.6 - (i / bars) * 0.6) : values[i]!;
    const up = Math.max(1, Math.round(v * top));
    const down = Math.max(peaks.length ? 1 : 0, Math.round(v * low));
    const isPlayed = i < played;
    const between = hovered !== null && (isPlayed ? i >= hovered : i < hovered);

    ctx.globalAlpha = between ? 0.6 : 1;
    ctx.fillStyle = isPlayed || (between && !isPlayed) ? css.outlineColor : css.color;
    ctx.fillRect(i * STEP, top - up, BAR, up);
    ctx.fillStyle =
      isPlayed || (between && !isPlayed) ? css.textDecorationColor : css.borderTopColor;
    ctx.fillRect(i * STEP, top + 1, BAR, down);
  }

  ctx.globalAlpha = 1;
}
