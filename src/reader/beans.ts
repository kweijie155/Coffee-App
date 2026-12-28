// How dark coffee beans are, from a photo of a few of them on white paper.
// The light in a kitchen may be yellow or dim, and a phone makes every photo as
// bright as it likes. So the beans are measured against the paper: it is white, in
// the same light and in the same photo.
import { glossary } from '../parser/glossary';
import type { PhotoPart } from '../storage/types';

export const BEANS_PIXELS = 240; // the longer side of the small copy to measure
export type BeansSeen = { light: number; part: PhotoPart } | { problem: 'no paper' | 'no beans' | 'too dark' };
export type PhotoRoast = 'light' | 'medium' | 'medium_dark' | 'dark';

const DIM = 0.06; // the brightest part has less light than this: too dark to see colours
const PAPER = { atLeast: 0.45, share: 0.1, piece: 0.03, alike: 1.3, yellowest: 2.4 }; // light next to the brightest part, part of the photo in all and in one piece, one colour, and how much more red than blue a lamp gives it
const SHADOW = 0.85; // paper with less light than this next to the rest lies in a shadow
const BEANS = { atMost: 0.34, share: 0.015 }; // light next to the paper, part of the photo
const GREEN = { atMost: 0.75, share: 0.3 }; // lighter than roasted beans and as rough: not roasted yet. Next to the dark part, which is only the gaps then
const ROUGH = { step: 0.12, share: 0.5 }; // beans have creases, gaps and shine. A bag or a cup of coffee is smooth
const MIDDLE = [0.25, 0.75]; // of the beans' pixels from dark to light. The rest is gaps and shine
const AROUND = { most: [0.04, 0.96], atLeast: 0.3 }; // the square to show: around most of them, and never less of the photo's shorter side than this

const LIGHT = Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const at = (sorted: ArrayLike<number>, share: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];
const median = (all: number[]) => at(Float64Array.from(all).sort(), 0.5);

// light: CIE L*, where the paper is 100 and black is 0. part: the square that is full
// of beans, to show them in a small round place.
export function beansIn(rgba: ArrayLike<number>, width: number, height: number): BeansSeen {
  const size = width * height;
  const rgb = (i: number) => [LIGHT[rgba[i * 4]], LIGHT[rgba[i * 4 + 1]], LIGHT[rgba[i * 4 + 2]]];
  const bright = Float64Array.from({ length: size }, (_, i) => { const [r, g, b] = rgb(i); return 0.2126 * r + 0.7152 * g + 0.0722 * b; });
  const most = at(bright.slice().sort(), 0.95);
  if (most < DIM) return { problem: 'too dark' };

  // The paper: bright, of one colour and in large pieces. The light on many single
  // beans can be just as bright.
  const all = Array.from({ length: size }, (_, i) => i);
  const lit = all.filter((i) => bright[i] > PAPER.atLeast * most);
  const [redness, blueness] = [median(lit.map((i) => rgb(i)[0] / rgb(i)[1])), median(lit.map((i) => rgb(i)[2] / rgb(i)[1]))];
  const alike = (a: number, b: number) => a < b * PAPER.alike && b < a * PAPER.alike;
  const isPaper = new Uint8Array(size);
  for (const i of lit) { const [r, g, b] = rgb(i); if (alike(r / g, redness) && alike(b / g, blueness)) isPaper[i] = 1; }
  const paper = pieces(inside(isPaper, width, height), width, height).filter((p) => p.pixels.length >= PAPER.piece * size).flatMap((p) => p.pixels);
  if (paper.length < PAPER.share * size || redness > PAPER.yellowest * blueness) return { problem: 'no paper' };

  // Everything next to the paper's own light at that place, as one side of a sheet
  // is always nearer to the window.
  const white = plane(paper, bright, width);
  const light = bright.map((y, i) => y / white(i % width, Math.floor(i / width)));

  // What reaches the edge of the photo is the counter around the paper. Unless there
  // is nothing else: then it is a large pile.
  const part = (from: number, to: number, edge: boolean) => {
    const is = Uint8Array.from(light, (l) => (l >= from && l < to ? 1 : 0));
    const kept = pieces(is, width, height).filter((p) => edge || !p.atEdge).flatMap((p) => p.pixels);
    return listOf(inside(mask(kept, size), width, height));
  };
  const pile = [false, true].map((edge) => part(0, BEANS.atMost, edge)).find((some) => some.length >= BEANS.share * size);
  // Rough: a pixel is clearly lighter or darker than the next one.
  const step = (i: number, j: number) => Math.abs(Math.log((light[i] + 0.002) / (light[j] + 0.002))) > ROUGH.step;
  const rough = (some: number[]) => some.filter((i) => step(i, i + 1) || step(i, i + width)).length;
  if (!pile || rough(pile) < ROUGH.share * pile.length || rough(part(BEANS.atMost, GREEN.atMost, false)) > GREEN.share * pile.length) return { problem: 'no beans' };

  const [r, g, b] = [0, 1, 2].map((c) => median(pile.map((i) => rgb(i)[c])));
  const brown = r / redness >= g && g >= b / blueness;
  if (!brown) return { problem: 'no beans' };

  const sorted = Float64Array.from(pile, (i) => light[i]).sort();
  const middle = sorted.slice(Math.floor(sorted.length * MIDDLE[0]), Math.ceil(sorted.length * MIDDLE[1]));
  const y = middle.reduce((sum, l) => sum + l, 0) / middle.length;
  return { light: Math.round((y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y) * 10) / 10, part: around(pile, width, height) };
}

function around(pile: number[], width: number, height: number): PhotoPart {
  const reach = (all: number[]) => { const sorted = Float64Array.from(all).sort(); return AROUND.most.map((share) => at(sorted, share)); };
  const [left, right] = reach(pile.map((i) => i % width));
  const [top, bottom] = reach(pile.map((i) => Math.floor(i / width)));
  // A wide pile fills it too: its middle is shown then.
  const side = Math.max(AROUND.atLeast * Math.min(width, height), Math.min(right - left, bottom - top, width, height));
  const from = (middle: number, whole: number) => Math.min(whole - side, Math.max(0, middle - side / 2));
  const share = (n: number) => Math.round(n * 1000) / 1000;
  const [x, y] = [from((left + right) / 2, width), from((top + bottom) / 2, height)];
  return { x: share(x / width), y: share(y / height), w: share(side / width), h: share(side / height) };
}

const mask = (pixels: number[], size: number) => { const is = new Uint8Array(size); for (const i of pixels) is[i] = 1; return is; };
const listOf = (is: Uint8Array) => { const out: number[] = []; is.forEach((yes, i) => { if (yes) out.push(i); }); return out; };

// The pixels whose neighbours belong to it too: no edges, and no single specks.
function inside(is: Uint8Array, width: number, height: number): Uint8Array {
  const out = new Uint8Array(is.length);
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const i = y * width + x;
    if (is[i] && is[i - 1] && is[i + 1] && is[i - width] && is[i + width]) out[i] = 1;
  }
  return out;
}

// The parts that hang together, and which of them touch the edge of the photo.
function pieces(is: Uint8Array, width: number, height: number): { pixels: number[]; atEdge: boolean }[] {
  const left = is.slice();
  const out: { pixels: number[]; atEdge: boolean }[] = [];
  for (let start = 0; start < left.length; start++) {
    if (!left[start]) continue;
    const pixels = [start];
    let atEdge = false;
    left[start] = 0;
    const take = (i: number) => { if (left[i]) { left[i] = 0; pixels.push(i); } };
    for (const i of pixels) { // it grows while this runs
      const [x, y] = [i % width, Math.floor(i / width)];
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) atEdge = true;
      if (x > 0) take(i - 1);
      if (x < width - 1) take(i + 1);
      if (y > 0) take(i - width);
      if (y < height - 1) take(i + width);
    }
    out.push({ pixels, atEdge });
  }
  return out;
}

// How bright the paper is at any place: a slope through its pixels, by least
// squares. Shadows on it are left out in the second round.
function plane(paper: number[], bright: Float64Array, width: number): (x: number, y: number) => number {
  let white = (_x: number, _y: number) => 0;
  for (const round of [1, 2]) {
    const some = round === 1 ? paper : paper.filter((i) => bright[i] > SHADOW * white(i % width, Math.floor(i / width)));
    const n = some.length;
    const mean = (f: (i: number) => number) => some.reduce((sum, i) => sum + f(i), 0) / n;
    const [mx, my, mz] = [mean((i) => i % width), mean((i) => Math.floor(i / width)), mean((i) => Math.log(bright[i]))];
    let [xx, xy, yy, xz, yz] = [0, 0, 0, 0, 0];
    for (const i of some) {
      const [x, y, z] = [(i % width) - mx, Math.floor(i / width) - my, Math.log(bright[i]) - mz];
      xx += x * x; xy += x * y; yy += y * y; xz += x * z; yz += y * z;
    }
    const det = xx * yy - xy * xy;
    const [a, b] = det > 0 ? [(xz * yy - yz * xy) / det, (yz * xx - xz * xy) / det] : [0, 0];
    white = (x, y) => Math.exp(mz + a * (x - mx) + b * (y - my));
  }
  return white;
}

export function roastFromBeans(light: number, { lightest_of }: { lightest_of: Record<Exclude<PhotoRoast, 'light'>, number> } = glossary.roast_from_photo): PhotoRoast {
  return (['dark', 'medium_dark', 'medium'] as const).find((level) => light <= lightest_of[level]) ?? 'light';
}
