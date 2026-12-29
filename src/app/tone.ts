// The colour of a coffee's card: that of K's bag when there is a photo, else that
// of its process. Only for show: no recipe uses it. The shades are worked out here
// and not in CSS, so a test can prove that the text can be read on all of them.
import type { CSSProperties } from 'react';
import type { Process } from '../engine';
import { oklchHex } from '../lib/oklab';
import type { BagColour, Bean } from '../storage/types';

const OF_PROCESS: Record<Process, BagColour> = {
  washed: { hue: 80, chroma: 0.045, light: 0.88 }, // sand
  natural: { hue: 42, chroma: 0.085, light: 0.8 }, // terracotta
  honey: { hue: 82, chroma: 0.105, light: 0.85 },
  experimental: { hue: 348, chroma: 0.05, light: 0.8 }, // plum
  wet_hulled: { hue: 120, chroma: 0.06, light: 0.83 }, // moss
};
export const toneOf = (bean: Pick<Bean, 'photo' | 'process_normalised'>): BagColour => bean.photo?.colour ?? OF_PROCESS[bean.process_normalised];

// card: the paper. lit and fold: where light falls on it, and where it folds.
// ink and soft: text.
interface Shades { card: string; lit: string; fold: string; ink: string; soft: string }

const between = (low: number, n: number, high: number) => Math.min(high, Math.max(low, n));

// The card is as light as the bag, except in the middle: there neither black nor
// white text can be read well, so it goes to the nearer side. At night all are dimmed.
// Matte: a loud bag is toned down, so that five of them look like one shelf.
function inMode({ hue, chroma, light }: BagColour, night: boolean): Shades {
  const dark = light < 0.52;
  const bag = dark ? between(0.28, light, 0.37) : between(0.75, light, 0.88);
  const card = !night ? bag : dark ? between(0.25, bag * 0.9, 0.32) : 0.36 + (bag - 0.75) * 0.25;
  const onDark = dark || night;
  const strength = dark ? Math.min(chroma * 1.7, 0.075) : between(0.045, chroma, 0.1); // else navy looks black, and a pastel bag white
  // Dark yellow is olive. Sand and honey stay brown in the dark, as they do in a dim room.
  const warm = onDark ? hue - 24 * Math.exp(-(((hue - 88) / 24) ** 2)) : hue;
  const shade = (l: number, share: number) => oklchHex(l, strength * share, warm);
  return {
    card: shade(card, 1), lit: shade(card + (onDark ? 0.04 : 0.035), 0.9), fold: shade(card - 0.08, 0.95),
    ink: shade(onDark ? 0.98 : 0.23, onDark ? 0.1 : 0.45), soft: shade(onDark ? 0.88 : 0.355, onDark ? 0.3 : 0.6),
  };
}
export const shades = (c: BagColour): Record<'light' | 'dark', Shades> => ({ light: inMode(c, false), dark: inMode(c, true) });

// src/beans.css picks the ones for the look the app is in.
const styleOf = (modes: Record<'light' | 'dark', object>): CSSProperties =>
  Object.fromEntries(Object.entries(modes).flatMap(([mode, s]) => Object.entries(s).map(([name, hex]) => [`--${name}-${mode}`, hex])));
export const toneStyle = (c: BagColour): CSSProperties => styleOf(shades(c));

// The drawn bag (CoffeePicture.tsx) of a coffee with a photo, in the colour of K's
// own, and the light around it on a page. Never so pale or so dark that it is lost on
// the page behind it.
export function paint({ hue, chroma, light }: BagColour): Record<'light' | 'dark', { bag: string; label: string; foot: string; wash: string }> {
  const inMode = (bag: number, label: number, foot: number) => ({
    bag: oklchHex(bag, chroma, hue), label: oklchHex(label, Math.min(chroma, 0.03), hue), foot: oklchHex(foot, Math.min(chroma, 0.075), hue), wash: oklchHex(0.8, Math.min(chroma, 0.1), hue),
  });
  return { light: inMode(between(0.32, light, 0.74), 0.95, 0.84), dark: inMode(between(0.46, light, 0.68), 0.9, 0.74) };
}
// src/pictures.css picks the ones for the look the app is in.
export const paintStyle = (c: BagColour): CSSProperties => styleOf(paint(c));
