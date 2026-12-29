import { beanShape } from '../app/beanShape';
import { calm } from '../app/device';
import { flight, FRAME_MS, grit, handful, type Grain, type Kind } from '../app/grains';
import type { RoastClass } from '../engine';
import { haunt, leave } from './ghost';

// Throws something over the screen: grounds out of the grinder, beans for a good shot.
// It takes no taps, VoiceOver doesn't see it, and it is gone once it has landed. It
// belongs to no screen, so it flies on while the next one comes in. How it flies is in
// src/app/grains.ts, how it looks in src/motion.css.

const MOST = 70; // at the same time. K turns the ring faster than grounds fall
const FADES = 0.72; // of its time is over when it starts to go
let layer: HTMLElement | null = null;

interface Point { x: number; y: number }
export const middleOf = (el: Element): Point => {
  const { left, top, width, height } = el.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2 };
};

function fling(kind: 'ground' | 'whole-bean' | 'crumb' | 'suds' | 'splash', grains: Grain[], inside?: string, how: Kind & { roast?: RoastClass | null } = {}) {
  if (calm()) return;
  if (!layer) {
    layer = document.createElement('div');
    layer.className = 'scatter';
    layer.setAttribute('aria-hidden', 'true');
    document.body.append(layer);
  }
  const over = layer;
  for (const grain of grains.slice(0, MOST - over.childElementCount)) {
    const el = document.createElement('i');
    el.className = kind;
    el.style.setProperty('--size', `${grain.size.toFixed(1)}px`);
    if (how.roast !== undefined) el.dataset.roast = how.roast ?? 'medium';
    if (inside) el.innerHTML = inside;
    over.append(el);
    const way = flight(grain, how);
    const flies = el.animate(
      way.map(({ x, y, turn }, i) => ({
        transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${turn.toFixed(0)}deg)`,
        opacity: Math.min(1, (1 - i / (way.length - 1)) / (1 - FADES)),
      })),
      { duration: (way.length - 1) * FRAME_MS },
    );
    flies.onfinish = flies.oncancel = () => {
      el.remove();
      if (over.childElementCount > 0 || layer !== over) return;
      over.remove();
      layer = null;
    };
  }
}
const seed = () => Math.random() * 2 ** 32;

// A pinch of grounds, each time K turns the dial by one notch: fine or coarse, as the
// dial says. way: 1 when the ring under the pointer goes to the left.
export function spill({ x, y }: Point, setting: number, dial: readonly [number, number], way: number): void {
  const { size, n } = grit(setting, dial);
  fling('ground', handful({ n, x, y, wide: 18, way: 90 + way * 30, spread: 70, speed: [30, 170], size: [size * 0.7, size * 1.3], ms: [340, 520] }, seed()));
}

// What K deletes is ground up from the top down, and the grounds fall.
const PARTS = 6;
const WIPE_MS = 330; // as .ground-up in src/motion.css
export function grindUp(el: HTMLElement): void {
  const { left, top, width, height } = el.getBoundingClientRect();
  const copy = leave(el, 'ground-up');
  if (!copy) return;
  el.style.visibility = 'hidden';
  haunt(document.body, copy, () => {
    copy.remove();
    el.style.visibility = ''; // it could not be deleted after all
  });
  const upper = Math.max(0, top);
  const part = (Math.min(innerHeight, top + height) - upper) / PARTS;
  for (let i = 0; i < PARTS; i++) {
    const grains = handful({ n: 11, x: left + width / 2, y: upper + part * i, wide: width * 0.94, way: 90, spread: 200, speed: [20, 150], size: [3, 7.5], ms: [420, 700] }, seed());
    setTimeout(() => fling('ground', grains.map((g) => ({ ...g, y: g.y + Math.random() * part }))), (i * WIPE_MS) / PARTS);
  }
}

// What flies off a bean that cracks: the one of the app's opening.
export function crumble({ x, y }: Point): void {
  fling('crumb', handful({ n: 11, x, y, wide: 40, way: -90, spread: 250, speed: [140, 520], size: [3, 8], ms: [460, 760] }, seed()));
}

// What comes off when a job of Upkeep is done (JobPicture.tsx), out of a picture of this
// size. Grounds fall from under the brush, or fly off a burr that spins. Suds rise.
export type Off = 'brushed' | 'spun' | 'suds' | 'splash';
export function comesOff(what: Off, { x, y }: Point, size: number): void {
  const some = (n: number, more: Partial<Parameters<typeof handful>[0]>) => handful({ n, x, y, wide: size * 0.5, way: 90, spread: 180, speed: [20, 110], size: [size * 0.035, size * 0.075], ms: [420, 680], ...more }, seed());
  if (what === 'brushed') for (const [i, side] of [-1, 1, -1, 1].entries()) setTimeout(() => fling('ground', some(5, { x: x + side * size * 0.12, way: 90 - side * 40 })), 110 + i * 130);
  if (what === 'spun') for (const i of [0, 1, 2]) setTimeout(() => fling('ground', some(7, { wide: 0, way: 0, spread: 360, speed: [size * 2.4, size * 4.6] })), 120 + i * 130);
  if (what === 'suds') fling('suds', some(9, { wide: size * 0.8, way: -90, spread: 120, speed: [30, 120], size: [size * 0.07, size * 0.17], ms: [800, 1400], spin: 0 }), undefined, { weight: -0.12, air: 3 });
  if (what === 'splash') fling('splash', some(9, { way: -90, spread: 110, speed: [size * 1.6, size * 3.4], size: [size * 0.045, size * 0.08], ms: [420, 640] }));
}

const beans = [false, true].map((round) => {
  const { rx, ry, seam, lit, dim, shine } = beanShape(round);
  return `<svg viewBox="70 70 372 372"><path class="bean-lit" d="${lit}"/><path class="bean-dim" d="${dim}"/><ellipse class="bean-edge" cx="256" cy="256" rx="${rx - 4}" ry="${ry - 4}"/><path class="bean-line" d="${seam}"/><path class="bean-shine" d="${shine}"/></svg>`;
});

// A handful of beans thrown up, in the roast of the coffee. big: for a good shot. Those
// fly over the whole screen.
export function throwBeans({ x, y }: Point, { roast, round = false, big = false }: { roast: RoastClass | null; round?: boolean; big?: boolean }): void {
  const much = big
    ? { n: 18, spread: 110, speed: [480, 1050], size: [18, 34], ms: [1100, 1500] } as const
    : { n: 8, spread: 100, speed: [190, 400], size: [11, 17], ms: [560, 820] } as const;
  fling('whole-bean', handful({ ...much, x, y, way: -90 }, seed()), beans[round ? 1 : 0], { roast });
}
