import { calm } from '../app/device';
import { lob } from '../app/grains';
import { ghost, haunt } from './ghost';

// Something jumps from its place into something else, and is gone there. A copy of it:
// the real one stays where it is, and what it lands in shows what it brought once it is
// there (--lands in src/motion.css is as long).
export const JUMP_MS = 440;
const STEPS = 22;
const HIGH = 30; // pixels above the higher of the two
const DROP = 15; // pixels

// instead: this one jumps, and not a copy.
export function jump(from: Element, into: Element, instead?: HTMLElement): void {
  const a = from.getBoundingClientRect();
  const b = into.getBoundingClientRect();
  if (calm() || b.bottom <= 0 || b.top >= innerHeight) return; // K can't see where it would land
  const copy = instead ?? (from.cloneNode(true) as HTMLElement | SVGElement);
  const [width, height] = instead ? [DROP, DROP] : [a.width, a.height];
  const [x, y] = [a.left + (a.width - width) / 2, a.top + (a.height - height) / 2];
  Object.assign(copy.style, { position: 'absolute', left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px`, margin: '0' });
  const way = lob(b.left + (b.width - width) / 2 - x, b.top + (b.height - height) / 2 - y, HIGH, STEPS);
  const box = ghost('jumping', copy);
  haunt(document.body, box);
  copy.animate(
    way.map(({ x, y }, i) => ({ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(300 * i) / STEPS}deg) scale(${(1 - (0.4 * i) / STEPS).toFixed(3)})` })),
    { duration: JUMP_MS },
  );
}

// Pushed a little by a tap beside it, and back again.
export function nudge(el: Element | null, x: number, y = 0): void {
  if (!el || calm()) return;
  const by = (part: number) => `${x * part}px ${y * part}px`;
  el.animate([{ translate: by(0) }, { translate: by(1), offset: 0.28, easing: 'ease-in-out' }, { translate: by(-0.3), offset: 0.68, easing: 'ease-in-out' }, { translate: by(0) }], { duration: 300, easing: 'ease-out' });
}
