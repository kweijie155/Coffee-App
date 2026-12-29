// What flies over the screen for a moment: coffee grounds, beans, drops, crumbs. The
// whole way of each one is worked out here before it flies, and the browser plays it
// (src/ui/scatter.ts). So it stays smooth, whatever the app is doing.

export interface Grain {
  x: number; y: number; // pixels
  vx: number; vy: number; // pixels a second. Down is more
  turn: number; spin: number; // degrees, and degrees a second
  size: number; // pixels
  ms: number; // how long it is there
}
export interface Point { x: number; y: number; turn: number }

export const FRAME_MS = 20; // a place for each of these. The browser fills in what is between
const GRAVITY = 1800; // pixels a second faster, each second
const FINE = 5; // steps in the sum for each place, so a bounce is where the floor is
const AIR = 0.6; // how much the air holds it back
const LIVELY = 0.42; // of its speed is left after a bounce
const ROUGH = 0.7; // of its way along the floor, and of its turning, is left too
const RESTS = 40; // pixels a second. Slower than that on the floor, and it lies still

// floor: how far down it can fall. It bounces there, lower each time, and lies still.
// weight: how hard it is pulled down. A bubble has less than none, so it rises.
export interface Kind { floor?: number; air?: number; weight?: number }
export function flight({ x, y, vx, vy, turn, spin, ms }: Grain, { floor = Infinity, air = AIR, weight = 1 }: Kind = {}): Point[] {
  const dt = FRAME_MS / FINE / 1000;
  const keeps = Math.exp(-air * dt);
  const way: Point[] = [{ x, y, turn }];
  let lies = false;
  while (way.length <= Math.round(ms / FRAME_MS)) {
    for (let i = 0; i < FINE; i++) {
      if (!lies) vy += GRAVITY * weight * dt;
      vx *= keeps;
      vy *= keeps;
      x += vx * dt;
      y += vy * dt;
      turn += spin * dt;
      if (y > floor) {
        y = floor;
        vy = -vy * LIVELY;
        vx *= ROUGH;
        spin *= ROUGH;
        lies = Math.abs(vy) < RESTS;
      }
      if (lies) {
        vy = 0;
        vx *= 0.94;
        spin *= 0.94;
      }
    }
    way.push({ x, y, turn });
  }
  return way;
}

type Between = readonly [least: number, most: number];
export interface Throw {
  n: number;
  x: number; y: number;
  wide?: number; // they come from a line this long, with x in its middle
  way: number; // degrees: 0 is to the right, -90 is up
  spread: number; // degrees, all of them together
  speed: Between;
  size: Between;
  ms: Between;
  spin?: number; // degrees a second at most, either way round
}

// Many at once, none like the other. The same seed gives the same handful.
export function handful({ n, x, y, wide = 0, way, spread, speed, size, ms, spin = 500 }: Throw, seed: number): Grain[] {
  const random = dice(seed);
  const some = ([least, most]: Between) => least + random() * (most - least);
  return Array.from({ length: n }, (_, i) => {
    const angle = ((way + spread * ((i + random()) / n - 0.5)) * Math.PI) / 180; // each has its own part of the fan
    const fast = some(speed);
    return {
      x: x + wide * (random() - 0.5), y,
      vx: Math.cos(angle) * fast, vy: Math.sin(angle) * fast,
      turn: random() * 360, spin: (random() * 2 - 1) * spin,
      size: some(size), ms: some(ms),
    };
  });
}

// Numbers between 0 and 1 that look like chance (mulberry32)
function dice(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The grounds that fall out of the dial at each notch: dust at its finest end, gravel at
// the coarsest. Only a picture. How coarse it really is, the grinder says.
const DUST = { size: 1.9, n: 7 };
const GRAVEL = { size: 5, n: 3 };
export function grit(setting: number, [finest, coarsest]: readonly [number, number]): { size: number; n: number } {
  const coarse = Math.min(1, Math.max(0, (setting - finest) / (coarsest - finest)));
  const at = (a: number, b: number) => a + (b - a) * coarse;
  return { size: at(DUST.size, GRAVEL.size), n: Math.round(at(DUST.n, GRAVEL.n)) };
}

// Thrown so that it lands on a spot dx to the right and dy down from here. high: how far
// its top is above the higher of the two.
export function lob(dx: number, dy: number, high: number, steps: number): { x: number; y: number }[] {
  const top = Math.max(0, -dy) + high;
  const up = -2 * (top + Math.sqrt(top * (top + dy)));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    return { x: dx * t, y: (dy - up) * t * t + up * t };
  });
}
