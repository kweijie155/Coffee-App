// What colour a coffee bag is, from a small copy of its photo. The pixels are put
// into groups of like colours, the counter around the bag is left out, and the
// largest group with a clear colour wins.
import { toOklab, type Lab } from '../lib/oklab';
import type { BagColour } from '../storage/types';

const ALIKE = 0.09; // two pixels this near each other are the same colour
const SHADE = 0.45; // light and shadow count for less than hue, so a crease doesn't split a bag
const GROUPS = 8;
const MIDDLE = { x: 0.3, y: 0.34 }; // half the width and height of the part where the bag is
const EDGE = 0.07; // the frame around the photo, where the counter shows
const COUNTER = { inEdge: 0.2, inMiddle: 0.35 }; // more than this of the edge and less than this of the middle: the counter
const ENOUGH = 0.1; // of the middle, for a colour to be the bag's
const DARK = 0.42;
const STRONGEST = 0.2;
const LAMP: [number, number] = [50, 115]; // the hues that yellow light gives a white bag

interface Group { mean: Lab; middle: number; edge: number }

const hueOf = ([, a, b]: Lab) => ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
// The strength a colour needs to be seen as one: little in the dark, more when light.
// A pastel bag has little, but only yellow could be the light in the room.
function coloured(lab: Lab): boolean {
  const [l, a, b] = lab;
  const byLamp = hueOf(lab) > LAMP[0] && hueOf(lab) < LAMP[1];
  return Math.hypot(a, b) >= (byLamp ? 0.012 + 0.043 * l : 0.024);
}

export function colourOf(rgba: ArrayLike<number>, width: number, height: number): BagColour | null {
  const pixels: { lab: Lab; middle: boolean; edge: boolean }[] = [];
  for (let i = 0; i < width * height; i++) {
    const [u, v] = [((i % width) + 0.5) / width, (Math.floor(i / width) + 0.5) / height];
    const middle = Math.abs(u - 0.5) < MIDDLE.x && Math.abs(v - 0.5) < MIDDLE.y;
    const edge = Math.min(u, 1 - u, v, 1 - v) < EDGE;
    if (middle || edge) pixels.push({ lab: toOklab(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]), middle, edge });
  }
  const inMiddle = pixels.filter((p) => p.middle).length;
  const inEdge = pixels.length - inMiddle;

  const groups: Group[] = [];
  let left = pixels;
  while (groups.length < GROUPS && left.some((p) => p.middle)) {
    const mean = centre(left.filter((p) => p.middle).map((p) => p.lab));
    const [mine, others] = [left.filter((p) => near(p.lab, mean)), left.filter((p) => !near(p.lab, mean))];
    if (!mine.some((p) => p.middle)) break;
    groups.push({ mean, middle: mine.filter((p) => p.middle).length / inMiddle, edge: inEdge ? mine.filter((p) => p.edge).length / inEdge : 0 });
    left = others;
  }

  const onBag = groups.filter((g) => !(g.edge > COUNTER.inEdge && g.middle < COUNTER.inMiddle)).sort((a, b) => b.middle - a.middle);
  if (!onBag.length) return null;
  const [largest] = onBag;
  const isDark = largest.mean[0] < DARK;
  const chosen = onBag.find((g) => g.middle >= ENOUGH && coloured(g.mean));
  if (!chosen && !isDark) return null;
  const { mean } = chosen ?? largest;
  return {
    hue: Math.round(hueOf(mean)) % 360,
    chroma: Math.round(Math.min(STRONGEST, Math.hypot(mean[1], mean[2])) * 1000) / 1000,
    light: Math.round((isDark ? largest : { mean }).mean[0] * 100) / 100, // a red logo on a black bag: a dark red card
  };
}

const near = (p: Lab, q: Lab) => Math.hypot((p[0] - q[0]) * SHADE, p[1] - q[1], p[2] - q[2]) < ALIKE;

// Where most of these colours are: starts at the fullest corner of the colour space
// and moves to the middle of what is near it.
function centre(labs: Lab[]): Lab {
  const boxes = new Map<string, Lab[]>();
  for (const lab of labs) {
    const box = [Math.floor(lab[0] / 0.16), Math.floor(lab[1] / 0.05), Math.floor(lab[2] / 0.05)].join();
    if (boxes.has(box)) boxes.get(box)!.push(lab); else boxes.set(box, [lab]);
  }
  let mean = average([...boxes.values()].sort((a, b) => b.length - a.length)[0]);
  for (let i = 0; i < 3; i++) mean = average(labs.filter((p) => near(p, mean)));
  return mean;
}
const average = (labs: Lab[]): Lab => [0, 1, 2].map((i) => labs.reduce((sum, p) => sum + p[i], 0) / labs.length) as Lab;
