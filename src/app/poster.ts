// The picture of a month, as a list of marks on a sheet. One list for two pens:
// src/ui/Poster.tsx draws it on the screen and src/app/picture.ts as the picture K can
// share, so what K sees is what K sends. The numbers here are only places and sizes.
import type { RoastClass } from '../engine';
import { beanShape, HOW_IT_LIES } from './beanShape';
import { cupsOn, monthName, stats, type Recap } from './recap';

export const WIDTH = 1080; // a portrait picture, as most apps show them
export const HEIGHT = 1350;

export type Mark = {
  look: string; // its class. src/poster.css has the colours
  roast?: RoastClass;
  day?: number; // of the month, for what stands in the calendar
  sum?: true; // of its days: it counts along while the beans fall
  at?: [x: number, y: number, scale: number, turn: number, mirrored?: boolean];
} & (
  | { d: string; line?: number } // line: drawn with a pen this wide. Without it, filled
  | { text: string; x: number; y: number; size: number; anchor?: 'middle' | 'end' }
  | { photo: true; x: number; y: number; width: number; height: number; round: number }
);

const LEFT = 72;
const RIGHT = WIDTH - LEFT;
const DAY = (RIGHT - LEFT) / 7;
const CALENDAR = { top: 304, height: 490 };
export const BARE = CALENDAR.top + CALENDAR.height + 30; // how high it is with only the calendar on it
const BEAN = [0.15, 0.2, 0.245]; // how large, for one cup, two, and three or more
const FACTS = { top: 872, apart: 128, across: 3 };
const TEAR = 1084;
const COFFEE = { top: 1124, picture: 150, text: 236 };
const LONG = { one: 26, two: 30, roaster: 34 }; // letters that fit on a line

const dot = (r: number) => `M${-r} 0a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const dashes = `M${LEFT} ${TEAR}${'h16m16 0'.repeat(29)}h8`;
const box = (x: number, y: number, side: number, r: number) => `M${x + r} ${y}h${side - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${side - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - side}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - side}a${r} ${r} 0 0 1 ${r} ${-r}Z`;

// A bean of the app, around its own middle
function bean(x: number, y: number, scale: number, turn: number, mirrored: boolean, roast: RoastClass, round: boolean, day?: number): Mark[] {
  const { rx, ry, lit, dim, seam, shine } = beanShape(round);
  const centred = { at: [x, y, scale, HOW_IT_LIES + turn, mirrored] as Mark['at'], roast, day };
  return [
    // At night this line keeps a dark roast apart from a dark poster.
    { ...centred, look: 'bean-rim', d: `M${256 - rx} 256a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`, line: 30 },
    { ...centred, look: 'bean-lit', d: lit }, { ...centred, look: 'bean-dim', d: dim },
    { ...centred, look: 'bean-line', d: seam, line: 24 }, { ...centred, look: 'bean-shine', d: shine, line: 20 },
  ];
}

const isRound = (species: string[]) => species.length > 0 && !species.includes('arabica');

// photo: whether K's photo of the coffee of the month can be shown. Else its bag is drawn.
export function poster(r: Recap, name: { coffee: string; roaster?: string }, photo = false): Mark[] {
  const [year, month] = r.month.split('-').map(Number);
  const text = (look: string, words: string, x: number, y: number, size: number, anchor?: 'middle' | 'end'): Mark => ({ look, text: words, x, y, size, ...(anchor && { anchor }) });
  const starts = new Date(year, month - 1, 1).getDay(); // the weekday of the first, 0 is Sunday
  const row = CALENDAR.height / Math.ceil((starts + r.days.length) / 7);
  const fits = Math.min(1, row / 92); // in a month of six weeks the rows are lower
  const marks: Mark[] = [
    { look: 'poster-sheet', d: `M0 0H${WIDTH}V${HEIGHT}H0Z` },
    // A cup has stood on it.
    { look: 'poster-ring', d: 'M1016-128a176 176 0 1 1-228 96', line: 15 },
    { look: 'poster-ring', d: 'M1052-96a176 176 0 0 1-150 312', line: 6 },
    text('ink', monthName(r.month), LEFT - 4, 148, 132),
    text('soft', String(year), RIGHT, 148, 60, 'end'),
    { ...text('ink', r.cups ? `${cupsOn(r)}${r.running ? ', so far' : ''}` : 'No coffee logged', LEFT, 222, 56), ...(r.cups && { sum: true }) },
    ...[...'SMTWTFS'].map((letter, i) => text('soft small', letter, LEFT + (i + 0.5) * DAY, 286, 40, 'middle')),
  ];

  r.days.forEach(({ cups, bean: coffee }, i) => {
    const at = starts + i;
    const x = LEFT + ((at % 7) + 0.5) * DAY;
    const y = CALENDAR.top + (Math.floor(at / 7) + 0.5) * row;
    const day = i + 1;
    if (cups === null) marks.push({ look: 'to-come', day, at: [x, y, 1, 0], d: dot(6) });
    else if (!cups || !coffee) marks.push({ ...text('soft small', String(day), x, y + 14, 40, 'middle'), day });
    // Every bean lies a little differently, and always the same way on the same day.
    else marks.push(...bean(x, y, fits * BEAN[Math.min(cups, BEAN.length) - 1], ((day * 47) % 37) - 18, day % 3 === 0, coffee.roast_class_resolved, isRound(coffee.species), day));
  });

  stats(r).forEach(([value, what], i) => {
    const x = LEFT + ((i % FACTS.across) * (RIGHT - LEFT)) / FACTS.across;
    const y = FACTS.top + Math.floor(i / FACTS.across) * FACTS.apart;
    marks.push({ ...text('ink', value, x, y, 72), sum: true }, text('soft small', what, x, y + 42, 40));
  });

  if (r.coffee) {
    const { bean: coffee, cups } = r.coffee;
    const { top, picture, text: x } = COFFEE;
    marks.push({ look: 'tear', d: dashes, line: 4 });
    if (photo) marks.push({ look: 'photo', photo: true, x: LEFT, y: top, width: picture * 0.88, height: picture, round: 18 });
    else marks.push(...bag(LEFT, top, picture / 60), ...bean(LEFT + 25 * (picture / 60), top + 35.6 * (picture / 60), 0.172, 0, false, coffee.roast_class_resolved, isRound(coffee.species)));
    const one = wrap(name.coffee, LONG.one);
    const lines = one.length > 1 ? wrap(name.coffee, LONG.two) : one;
    const [size, apart] = lines.length > 1 ? [48, 50] : [60, 0];
    marks.push(text('soft small', 'Coffee of the month', x, lines.length > 1 ? top + 14 : top + 28, 40));
    lines.forEach((line, i) => marks.push(text('ink', line, x, (lines.length > 1 ? top + 66 : top + 91) + i * apart, size)));
    marks.push(text('soft small', [...(name.roaster ? [cut(name.roaster, LONG.roaster)] : []), `${cups} ${cups === 1 ? 'cup' : 'cups'}`].join(', '), x, lines.length > 1 ? top + 162 : top + 142, 40));
  }
  return marks;
}

// The bag of a coffee without a photo, on the grid of CoffeePicture.tsx
function bag(x: number, y: number, scale: number): Mark[] {
  const at: Mark['at'] = [x, y, scale, 0];
  return [
    { look: 'paper-front', at, d: `M6.6 4${'l2.3-2.2 2.3 2.2'.repeat(8)}L46.4 56.5a2.5 2.5 0 0 1-2.5 2.7H6.1a2.5 2.5 0 0 1-2.5-2.7Z` },
    { look: 'paper-side', at, d: 'M43.4 4l3 52.5a2.5 2.5 0 0 1-2.5 2.7h-2.9L39.2 12Z' },
    { look: 'crimp', at, d: 'M6.5 7.3H43.5M6.3 10.3H43.7', line: 0.9 },
    { look: 'bag-label', at, d: box(7.25, 18, 35.5, 5.3) },
  ];
}

// Names from a label can be long. Two lines at most, and whole words where there are
// any. Chinese, Japanese and Korean signs are twice as wide.
const WIDE = /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uff60]/;
const widthOf = (text: string) => [...text].reduce((n, c) => n + (WIDE.test(c) ? 2 : 1), 0);
function cut(text: string, most: number): string {
  if (widthOf(text) <= most) return text;
  let kept = '';
  for (const c of text) {
    if (widthOf(kept + c) > most - 3) break;
    kept += c;
  }
  const word = kept.lastIndexOf(' ');
  return `${(word > 0 && text[kept.length] !== ' ' ? kept.slice(0, word) : kept).trimEnd()}...`;
}
export function wrap(text: string, most: number): string[] {
  if (widthOf(text) <= most) return [text];
  let end = 0; // of the words that fit
  for (let i = 1; i < text.length; i++) if (text[i] === ' ' && widthOf(text.slice(0, i)) <= most) end = i;
  return end ? [text.slice(0, end), cut(text.slice(end + 1), most)] : [cut(text, most)];
}
