import { type RefObject, useCallback, useEffect, useRef } from "react";

import { draw } from "./draw";

const RISE_MS = 650;

/**
 * Keeps the drawn waveform up to date: on every change, new size and new theme.
 * With `rising` it stands up from its baseline once, when the page opens.
 */
export function useWaveCanvas(
  canvas: RefObject<HTMLCanvasElement | null>,
  { peaks, progress, hover }: { peaks: number[]; progress: number; hover: number | null },
  rising: boolean,
) {
  /** How far the bars have risen, from 0 to 1. */
  const rise = useRef(rising ? 0 : 1);
  const paint = useCallback(() => {
    if (canvas.current) {
      draw(canvas.current, peaks, progress, hover, rise.current);
    }
  }, [canvas, peaks, progress, hover]);
  // The effects below run once, but must always draw what is current.
  const latest = useRef(paint);

  latest.current = paint;
  useEffect(paint, [paint]);

  useEffect(() => {
    if (rise.current === 1) {
      return;
    }

    const finish = () => {
      rise.current = 1;
      latest.current();
    };

    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return finish();
    }

    let frame = 0;
    let from = 0;
    const step = (now: number) => {
      from ||= now;
      rise.current = Math.min(1, (now - from) / RISE_MS);
      latest.current();

      if (rise.current < 1) {
        frame = requestAnimationFrame(step);
      }
    };

    frame = requestAnimationFrame(step);
    // Tabs in the background get no frames; the sound must be there when they are opened.
    const late = setTimeout(finish, RISE_MS * 2);

    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(late);
      rise.current = 1;
    };
  }, []);

  useEffect(() => {
    const again = () => latest.current();
    const size = new ResizeObserver(again);

    if (canvas.current) {
      size.observe(canvas.current);
    }

    const scheme = matchMedia("(prefers-color-scheme: dark)");

    scheme.addEventListener("change", again);
    const theme = new MutationObserver(again);

    theme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "style"],
    });

    return () => {
      size.disconnect();
      theme.disconnect();
      scheme.removeEventListener("change", again);
    };
  }, [canvas]);
}
