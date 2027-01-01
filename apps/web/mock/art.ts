/** Cover art and portraits for the mock, drawn in code. Seeded, so they never change. */
import { seededRandom } from "./random.ts";

export type Palette = [string, string, string, string];
const f = (n: number) => n.toFixed(1);

export const svg = (body: string, bg: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="600" height="600"><rect width="600" height="600" fill="${bg}"/>${body}</svg>`;

const covers: Record<string, (p: Palette, r: () => number) => string> = {
  contour([bg, a, b], r) {
    const cx = 220 + r() * 160;
    const cy = 220 + r() * 160;
    const ph = Array.from({ length: 4 }, () => r() * 6.3);
    let s = "";

    for (let k = 24; k > 0; k--) {
      let d = "";

      for (let t = 0; t <= 72; t++) {
        const g = (t / 72) * Math.PI * 2;
        const q =
          k *
          19 *
          (1 +
            0.16 * Math.sin(2 * g + ph[0]!) +
            0.1 * Math.sin(3 * g + ph[1]! + k * 0.09) +
            0.05 * Math.sin(5 * g + ph[2]!));

        d += `${t ? "L" : "M"}${f(cx + q * Math.cos(g))} ${f(cy + q * Math.sin(g))}`;
      }

      const fill = { 6: b, 3: a }[k] ?? "none";

      s += `<path d="${d}Z" fill="${fill}" stroke="${a}" stroke-width="${k % 5 ? 2.5 : 6}"/>`;
    }

    return svg(s, bg);
  },
  tiles([bg, a, b, c], r) {
    let s = "";

    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < 5; x++) {
        const X = x * 120;
        const Y = y * 120;
        const col = [a, b, c][Math.floor(r() * 3)]!;
        const k = Math.floor(r() * 4);
        const corner = [
          [X, Y, 1, 1],
          [X + 120, Y, -1, 1],
          [X + 120, Y + 120, -1, -1],
          [X, Y + 120, 1, -1],
        ][k]!;
        const [px, py, sx, sy] = corner as [number, number, number, number];

        if (r() < 0.14) {
          s += `<circle cx="${X + 60}" cy="${Y + 60}" r="60" fill="${col}"/>`;
        } else {
          s += `<path d="M${px} ${py}h${120 * sx}a120 120 0 0 ${sx * sy > 0 ? 1 : 0} ${-120 * sx} ${120 * sy}z" fill="${col}"/>`;
        }
      }
    }

    return svg(s, bg);
  },
  hills([bg, a, b, c], r) {
    let s = `<circle cx="${f(150 + r() * 300)}" cy="190" r="${f(60 + r() * 50)}" fill="${c}"/>`;

    [a, b, a, "#14110f"].forEach((col, i) => {
      const y = 250 + i * 85;
      const ph = r() * 6;
      const w = 0.006 + r() * 0.007;
      let d = `M0 600L0 ${y}`;

      for (let x = 0; x <= 600; x += 12) {
        d += `L${x} ${f(y + 46 * Math.sin(x * w + ph) + 16 * Math.sin(x * w * 2.7 + ph * 2))}`;
      }

      s += `<path d="${d}L600 600Z" fill="${col}" ${i === 2 ? 'opacity=".55"' : ""}/>`;
    });

    return svg(s, bg);
  },
  halftone([bg, a, b], r) {
    const cx = 150 + r() * 300;
    const cy = 150 + r() * 300;
    let s = `<circle cx="${f(600 - cx)}" cy="${f(600 - cy)}" r="150" fill="${b}"/>`;

    for (let y = 0; y < 25; y++) {
      for (let x = 0; x < 25; x++) {
        const X = x * 25 + 12 * (y % 2);
        const Y = y * 25;
        const q = 14 * Math.max(0, 1 - Math.hypot(X - cx, Y - cy) / 430);

        if (q > 1) {
          s += `<circle cx="${X}" cy="${Y}" r="${f(q)}" fill="${a}"/>`;
        }
      }
    }

    return svg(s, bg);
  },
  // A spiral staircase, looking down the well.
  stairs([bg, a, b, c], r) {
    let s = "";
    const start = r() * 360;

    for (let k = 0; k < 40; k++) {
      const g = ((start + k * 15) * Math.PI) / 180;
      const h = ((start + (k + 1) * 15) * Math.PI) / 180;
      const R = 430 * 0.945 ** k;
      const q = 0.26 * R;
      const at = (rad: number, t: number) =>
        `${f(300 + rad * Math.cos(t))} ${f(300 + rad * Math.sin(t))}`;
      const striped = k % 2 ? a : c;
      const col = k === 21 ? b : striped;

      s += `<path d="M${at(q, g)}L${at(R, g)}A${f(R)} ${f(R)} 0 0 1 ${at(R, h)}L${at(q, h)}Z" fill="${col}" stroke="${bg}" stroke-width="4"/>`;
    }

    return svg(`${s}<circle cx="300" cy="300" r="20" fill="${bg}"/>`, bg);
  },
  leaves([bg, a, b, c], r) {
    let s = "";

    for (let k = 0; k < 11; k++) {
      const x = r() * 600;
      const y = r() * 600;
      const g = r() * 360;
      const l = 130 + r() * 130;
      const w = l * 0.24;
      const col = [a, b, c][k % 3]!;

      s += `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(g)})"><path d="M0 0C${f(w)} ${f(-l * 0.3)} ${f(w)} ${f(-l * 0.7)} 0 ${f(-l)}C${f(-w)} ${f(-l * 0.7)} ${f(-w)} ${f(-l * 0.3)} 0 0Z" fill="${col}"/><path d="M0 40V${f(-l * 0.86)}" stroke="${bg}" stroke-width="5"/></g>`;
    }

    return svg(s, bg);
  },
  city([bg, a, b, c], r) {
    let s = "";
    let x = -10;

    while (x < 600) {
      const w = 60 + r() * 70;
      const h = 160 + r() * 330;
      const col = r() < 0.5 ? a : b;

      s += `<rect x="${f(x)}" y="${f(600 - h)}" width="${f(w)}" height="${f(h)}" fill="${col}"/>`;

      for (let wy = 600 - h + 22; wy < 580; wy += 34) {
        for (let wx = x + 14; wx < x + w - 16; wx += 24) {
          if (r() < 0.55) {
            s += `<rect x="${f(wx)}" y="${f(wy)}" width="11" height="17" fill="${r() < 0.6 ? c : bg}"/>`;
          }
        }
      }

      x += w + 3;
    }

    return svg(s, bg);
  },
  paper([bg, a, b, c], r) {
    let s = "";

    [a, b, c, a].forEach((col, i) => {
      const cx = 140 + (i % 2) * 300 + r() * 40;
      const cy = 150 + Math.floor(i / 2) * 290 + r() * 30;
      let d = "";
      const arms = 5 + Math.floor(r() * 4);
      const ph = r() * 6;
      const pts = Array.from({ length: arms * 2 }, (_, k) => {
        const g = ph + (k * Math.PI) / arms;
        const q = k % 2 ? 48 + r() * 18 : 150 + r() * 50;

        return [cx + q * Math.cos(g), cy + q * Math.sin(g)] as const;
      });

      pts.forEach((p, k) => {
        const n = pts[(k + 1) % pts.length]!;
        const m = [(p[0] + n[0]) / 2, (p[1] + n[1]) / 2];

        d += k
          ? `Q${f(p[0])} ${f(p[1])} ${f(m[0]!)} ${f(m[1]!)}`
          : `M${f((p[0] + pts.at(-1)![0]) / 2)} ${f((p[1] + pts.at(-1)![1]) / 2)}Q${f(p[0])} ${f(p[1])} ${f(m[0]!)} ${f(m[1]!)}`;
      });
      s += `<path d="${d}Z" fill="${col}"/>`;
    });

    return svg(s, bg);
  },
  arcs([bg, a, b, c], r) {
    let s = "";
    const o = r() < 0.5 ? 0 : 600;

    for (let k = 14; k > 0; k--) {
      s += `<circle cx="${o}" cy="600" r="${k * 54}" fill="${[a, bg, b, bg, c, bg][k % 6]}"/>`;
    }

    return svg(s, bg);
  },
};

export type Cover = keyof typeof covers;
export const cover = (style: string, palette: Palette, seed: number) =>
  covers[style]!(palette, seededRandom(seed * 131 + 7));
