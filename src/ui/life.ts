import { calm } from '../app/device';
import { nextTurn, pause, rests } from '../app/life';
import { act } from './acts';

// Still life: while K only looks, one picture on the screen does something small now and
// then, what it would do on a real counter. When and which one is decided in
// src/app/life.ts. Started from here and not in the CSS, where a picture would play the
// way it came in again each time one of these is over.

type Does = [picture: string, part: string, frames: PropertyIndexedKeyframes, ms: number, after?: number];
const STEP_MS = 240; // two drops, two wisps of steam: one shortly after the other
const GENTLE = 'cubic-bezier(0.45, 0, 0.35, 1)'; // nothing here is in a hurry
const BAG = '.coffee[data-process]:not([data-state=finished])'; // the days of a finished one are over
const LABEL = `:is(${BAG}, .window[data-process])`;

const swing = (...by: number[]) => ({ rotate: [0, ...by, 0].map((deg) => `${deg}deg`) });
const move = (...to: string[]) => ({ translate: ['0 0', ...to, '0 0'] });
const slide = (by: number) => ({ translate: ['0 0', `${by}px 0`] }); // waves: one length on, they look the same

const LIFE: Does[] = [
  // A bag: light on the foil, the paper or K's photo, its bean turns over a little, and what
  // tells how it was processed moves
  ['.bag-card', '.foil::after', { translate: ['-140% 0', '330% 0'] }, 1500],
  ['.window:has(img)', '.pane::before', { translate: ['-160% 0', '260% 0'] }, 1200],
  [BAG, '::after', { backgroundPosition: ['190% 0', '-90% 0'] }, 1100],
  [LABEL, '.bean', swing(13, -5), 1300, 200],
  [LABEL, '.wave.far', slide(32), 2600],
  [LABEL, '.wave.near', slide(-32), 2600],
  [LABEL, '.drop', { translate: ['0 0', '0 20px', '0 -16px', '0 0'], opacity: [1, 0, 0, 1], offset: [0, 0.34, 0.5, 1] }, 1900, 300],
  [LABEL, '.leaf', swing(-8, 6, -3), 2200],
  [LABEL, '.syrup', { scale: ['1 1', '1 1.13', '1 1'] }, 2400],
  [LABEL, '.bubble', move('0 -5px', '0 1px'), 2000],
  [BAG, '.badge.cold path', { rotate: ['0deg', '60deg'] }, 1600],
  // The drink steams and is not quite still. The machine steams while it is warm.
  ['.drink-picture', '.steam', { opacity: [0, 0.75, 0.6, 0], translate: ['0 3px', '0 0', '0 -3px', '0 -6px'], scale: ['1 0.7', '1 1', '1 1.1', '1 1.2'] }, 2500],
  ['.drink-picture', '.slosh', { transform: ['none', 'skewY(3deg)', 'skewY(-2.5deg)', 'skewY(1.2deg)', 'none'] }, 1700],
  ['.machine.warm', '.machine-steam', { opacity: 0.15, translate: '0 -2px', offset: 0.5 }, 1900],
  // The jar: the beans in it settle
  ['.jar', '.jar-beans', move('0.8px -2.5px', '-1.2px 0', '0.5px -1px'), 620, 300],
  ['.jar', '.jar-shine', { opacity: 0.72, offset: 0.5 }, 1300],
  // The cup beside the taste questions: a ripple
  ['.taste-cup', '.cup-light', swing(24), 2400],
  // The larger drawings: the needle twitches, the dial goes one notch on, the cup steams
  ['.scene', '.needle', swing(30, 12, 20), 1700],
  ['.scene', '.dial-turns', { rotate: ['0deg', '45deg'] }, 800, 700],
  ['.scene', '.scene-steam', { opacity: 0.2, translate: '0 -5px', offset: 0.5 }, 2600],
  ['.scene', '.gap-line', { strokeDashoffset: ['0', '-45.6'] }, 3000],
  ['.bean-mark', '', swing(-5, 4, -2), 1500],
  ['.three-cups', '.moving-cup', { ...move('0 -5px'), composite: 'add' }, 480],
  // The map: the places K's coffees are from light up one after another, and the pin hops
  ['.world:not(.zoomed)', '.glow', { opacity: 0.75, scale: '1.25', offset: 0.5 }, 1200],
  ['.world.zoomed', '.world-names .lit > circle', { scale: '1.22', offset: 0.5 }, 640],
  ['.world.zoomed', '.pin-stuck', move('0 -7px', '0 0', '0 -2px'), 720],
];
const PICTURES = [...new Set(LIFE.map(([picture]) => picture))].join();
const ICONS = 'h2 > .icon'; // where there is no picture, one of these does what it stands for

const partsOf = (it: Element) => LIFE.flatMap(([picture, part, frames, duration, after = 0]) => {
  if (!it.matches(picture)) return [];
  const [inside, light] = part.split('::'); // light that is not an element of its own
  return [...(inside ? it.querySelectorAll(inside) : [it])].map((el, i) => ({ el, frames, how: { duration, delay: after + i * STEP_MS, easing: GENTLE, pseudoElement: light && `::${light}` } }));
});

// On the screen, and not behind the bars at its foot
const inView = (el: Element) => {
  const { left, top, width, height } = el.getBoundingClientRect();
  const over = height > 0 && document.elementFromPoint(left + width / 2, top + height / 2);
  return over ? !over.closest('.action-bar, .tabs') : false;
};
// What came in with the screen may still be on its way. The light that K's scrolling
// moves always is, and doesn't count.
const moves = (el: Element) => el.getAnimations({ subtree: true }).some((a) => a.playState === 'running' && a.timeline === document.timeline);

function there(): Element[] {
  const screen = document.querySelector('dialog[open]') ?? document.querySelector('main');
  if (calm() || !screen) return [];
  const seen = (which: string) => [...screen.querySelectorAll(which)].filter(inView);
  const pictures = seen(PICTURES).map((it) => ({ it, parts: partsOf(it) })).filter(({ parts }) => parts.length > 0);
  if (pictures.length === 0) return seen(ICONS);
  return pictures.filter(({ parts }) => !parts.some(({ el }) => moves(el))).map(({ it }) => it);
}

function live(it: Element): void {
  if (it.matches(ICONS)) act(it as SVGElement);
  for (const { el, frames, how } of partsOf(it)) el.animate(frames, how);
}

export function stillLife(): void {
  let touched = performance.now();
  let last: Element | null = null;
  let waits = 0;
  const turn = () => {
    const quiet = { since_touch_ms: performance.now() - touched, hidden: document.hidden };
    waits = rests(quiet) ? 0 : window.setTimeout(turn, pause(Math.random()));
    last = nextTurn(waits ? there() : [], last, quiet, Math.random()); // none after one that is alone, so it can be that one again
    if (last) live(last);
  };
  const touch = () => {
    touched = performance.now();
    waits ||= window.setTimeout(turn, pause(Math.random())); // it was resting
  };
  for (const sign of ['pointerdown', 'scroll', 'input', 'visibilitychange']) document.addEventListener(sign, touch, { passive: true, capture: true });
  touch();
}
