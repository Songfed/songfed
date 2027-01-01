import { svg } from "./art.ts";
import { seededRandom } from "./random.ts";

const skins = ["#f0c7a4", "#d99e73", "#a9714b", "#7a4a2e", "#54311f", "#e8b48c"];
const hairs = ["#1b1512", "#3b2417", "#7a4524", "#c98a3b", "#8d8580", "#22252e"];
const pick = (from: string[], random: () => number) => from[Math.floor(random() * from.length)]!;

/** What is behind and on top of the head, for each cut. */
const cuts: ((hair: string, shirt: string) => { back?: string; top?: string })[] = [
  (hair) => ({
    top: `<path d="M192 262C180 130 420 110 410 262C380 215 300 205 192 262Z" fill="${hair}"/>`,
  }),
  (hair) => ({
    back: `<path d="M170 300C150 120 450 120 430 300L450 470H150Z" fill="${hair}"/>`,
    top: `<path d="M190 290C190 130 410 130 410 290C370 225 330 200 300 200C260 215 210 240 190 290Z" fill="${hair}"/>`,
  }),
  (_, shirt) => ({
    top: `<path d="M186 250C190 130 410 130 414 250Z" fill="${shirt}"/><rect x="176" y="236" width="248" height="34" rx="17" fill="${shirt}"/>`,
  }),
  (hair) => ({ back: `<circle cx="300" cy="235" r="172" fill="${hair}"/>` }),
  (hair) => ({
    top: `<path d="M205 220C230 140 370 140 395 220C340 190 260 190 205 220Z" fill="${hair}"/><path d="M205 330C210 440 390 440 395 330C360 375 240 375 205 330Z" fill="${hair}"/>`,
  }),
];

/** Flat portraits: a head, hair and shoulders in a few cuts. */
export function portrait(seed: number, bg: string, shirt: string): string {
  const r = seededRandom(seed * 977 + 3);
  const skin = pick(skins, r);
  const hair = pick(hairs, r);
  const { back = "", top = "" } = cuts[seed % cuts.length]!(hair, shirt);
  const glasses =
    r() < 0.35
      ? `<g fill="none" stroke="#161413" stroke-width="9"><circle cx="255" cy="290" r="34"/><circle cx="345" cy="290" r="34"/><path d="M289 288h22"/></g>`
      : "";

  return svg(
    `${back}<path d="M90 600C90 470 200 440 300 440S510 470 510 600Z" fill="${shirt}"/><path d="M255 390h90v70c-20 32-70 32-90 0Z" fill="${skin}"/><path d="M255 405c25 26 65 26 90 0v22c-25 24-65 24-90 0Z" fill="#000" opacity=".16"/><ellipse cx="300" cy="295" rx="104" ry="126" fill="${skin}"/><circle cx="258" cy="292" r="9" fill="#161413"/><circle cx="342" cy="292" r="9" fill="#161413"/><path d="M268 358q32 ${10 + Math.floor(r() * 18)} 64 0" fill="none" stroke="#161413" stroke-width="8" stroke-linecap="round"/>${top}${glasses}`,
    bg,
  );
}
