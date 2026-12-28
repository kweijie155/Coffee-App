// The beans K took a photo of, from light to dark. Their lightness was measured
// against white paper (src/reader/beans.ts).
import type { RoastClass } from '../engine';
import { glossary } from '../parser/glossary';
import { roastFromBeans, type PhotoRoast } from '../reader/beans';
import type { Bean } from '../storage/types';
import { isGuess } from './bagDraft';

export interface Shade {
  bean: Bean;
  light: number; // CIE L*, the paper is 100
  roast: PhotoRoast; // what they look like
  printed: boolean; // whether the coffee's level is on its bag, or K's guess
}

export const lightToDark = (beans: Iterable<Bean>): Shade[] =>
  [...beans]
    .flatMap((bean) => (typeof bean.beans_photo?.light === 'number' ? [{ bean, light: bean.beans_photo.light, roast: roastFromBeans(bean.beans_photo.light), printed: !isGuess(bean) }] : []))
    .sort((a, b) => b.light - a.light);

// The levels a photo can tell apart, from light to dark.
export const SHADES = ['light', 'medium', 'medium_dark', 'dark'] as const satisfies RoastClass[];

// Where a lightness is on a scale from light (0) to dark (1), on which every level is
// equally wide.
export function placeOf(light: number, { ends, lightest_of }: { ends: number[]; lightest_of: Record<Exclude<PhotoRoast, 'light'>, number> } = glossary.roast_from_photo): number {
  const edges = [ends[0], lightest_of.medium, lightest_of.medium_dark, lightest_of.dark, ends[1]];
  if (light >= edges[0]) return 0;
  const i = edges.findIndex((edge) => light >= edge);
  if (i < 0) return 1;
  return (i - 1 + (edges[i - 1] - light) / (edges[i - 1] - edges[i])) / (edges.length - 1);
}
