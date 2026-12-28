// The colour of a coffee's card: that of K's bag when there is a photo, else that
// of its process. Only for show: no recipe uses it. The shades are worked out here
// and not in CSS, so a test can prove that the text can be read on all of them.
import type { CSSProperties } from 'react';
import type { Process } from '../engine';
import { oklchHex } from '../lib/oklab';
import type { BagColour, Bean } from '../storage/types';

const OF_PROCESS: Record<Process, BagColour> = {
  washed: { hue: 217, chroma: 0.072, light: 0.82 },
  natural: { hue: 33, chroma: 0.14, light: 0.77 },
  honey: { hue: 80, chroma: 0.14, light: 0.84 },
  experimental: { hue: 300, chroma: 0.12, light: 0.78 },
  wet_hulled: { hue: 134, chroma: 0.12, light: 0.81 },
};
export const toneOf = (bean: Pick<Bean, 'photo' | 'process_normalised'>): BagColour => bean.photo?.colour ?? OF_PROCESS[bean.process_normalised];

// card: the paper. lit and fold: where light falls on it, and where it folds.
// ink and soft: text.
interface Shades { card: string; lit: string; fold: string; ink: string; soft: string }

const between = (low: number, n: number, high: number) => Math.min(high, Math.max(low, n));

// The card is as light as the bag, except in the middle: there neither black nor
// white text can be read well, so it goes to the nearer side. At night all are dimmed.
function inMode({ hue, chroma, light }: BagColour, night: boolean): Shades {
  const dark = light < 0.52;
  const bag = dark ? between(0.28, light, 0.37) : between(0.75, light, 0.88);
  const card = !night ? bag : dark ? between(0.25, bag * 0.9, 0.32) : 0.36 + (bag - 0.75) * 0.25;
  const onDark = dark || night;
  const strength = dark ? chroma * 1.7 : Math.max(chroma, 0.045); // else navy looks black, and a pastel bag white
  const shade = (l: number, share: number) => oklchHex(l, strength * share, hue);
  return {
    card: shade(card, 1), lit: shade(card + (onDark ? 0.04 : 0.035), 0.9), fold: shade(card - 0.08, 0.95),
    ink: shade(onDark ? 0.98 : 0.23, onDark ? 0.1 : 0.45), soft: shade(onDark ? 0.88 : 0.355, onDark ? 0.3 : 0.6),
  };
}
export const shades = (c: BagColour): Record<'light' | 'dark', Shades> => ({ light: inMode(c, false), dark: inMode(c, true) });

// src/beans.css picks the ones for the mode the phone is in.
export const toneStyle = (c: BagColour): CSSProperties =>
  Object.fromEntries(Object.entries(shades(c)).flatMap(([mode, s]) => Object.entries(s).map(([name, hex]) => [`--${name}-${mode}`, hex]))) as CSSProperties;
