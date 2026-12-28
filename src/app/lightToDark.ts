// The beans K took a photo of, from light to dark. Their lightness was measured
// against white paper (src/reader/beans.ts).
import type { RoastClass } from '../engine';
import { glossary } from '../parser/glossary';
import { roastFromBeans, type PhotoRoast } from '../reader/beans';
import type { Bean } from '../storage/types';
import { isGuess } from './bagDraft';
import { ROAST } from './words';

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

// The levels on a bag that a photo would call by this name.
const FITS: Record<PhotoRoast, RoastClass[]> = { light: ['very_light', 'light', 'medium_light'], medium: ['medium_light', 'medium'], medium_dark: ['medium_dark'], dark: ['dark'] };
const SAME = 0.8; // nearer than this in lightness, nobody sees a difference

// What to say about the beans in a coffee's photo. use: another level to offer, when
// there is none on the bag. Null when they couldn't be measured.
export function aboutShade(bean: Bean, row: Shade[], nameOf: (bean: Bean) => string): { looks: string; beside: string | null; use: PhotoRoast | null } | null {
  const mine = row.find((s) => s.bean.id === bean.id);
  if (!mine) return null;
  const level = ROAST[bean.roast_class_resolved].toLowerCase();
  const look = `They look ${ROAST[mine.roast].toLowerCase()}`;
  const fits = FITS[mine.roast].includes(bean.roast_class_resolved);
  const looks = mine.printed
    ? (fits ? `${look}, as the bag says.` : `${look}. The bag says ${level}, and the recipe goes by the bag.`)
    : bean.roast_class_resolved === mine.roast ? `${look}, and the recipe goes by that.`
      : (fits ? `${look}, which fits your guess, ${level}.` : `${look}. You guessed ${level}.`);

  const others = row.filter((s) => s !== mine);
  const same = others.find((s) => Math.abs(s.light - mine.light) < SAME);
  const [lighter, darker] = [others.filter((s) => s.light > mine.light).at(-1), others.find((s) => s.light < mine.light)];
  const than = [lighter && `darker than ${nameOf(lighter.bean)}`, darker && `lighter than ${nameOf(darker.bean)}`].filter(Boolean).join(', ');
  const beside = same ? `About as dark as ${nameOf(same.bean)}.` : than && `${than[0].toUpperCase()}${than.slice(1)}.`;
  return { looks, beside: beside || null, use: !mine.printed && !fits ? mine.roast : null };
}

// Places on a scale from 0 to 1, in order, moved until each has a gap to the next.
export function apart(places: number[], gap: number): number[] {
  const room = Math.min(gap, places.length > 1 ? 1 / (places.length - 1) : gap);
  // Those that touch move as one group, which stays around its own middle.
  const groups: { middle: number; of: number }[] = [];
  for (const place of places) {
    let group = { middle: place, of: 1 };
    const far = ({ of }: { of: number }) => ((of - 1) * room) / 2;
    const keep = (g: typeof group) => ({ ...g, middle: Math.min(1 - far(g), Math.max(far(g), g.middle)) });
    group = keep(group);
    while (groups.length && groups.at(-1)!.middle + far(groups.at(-1)!) + room > group.middle - far(group) + 1e-12) {
      const before = groups.pop()!;
      group = keep({ middle: (before.middle * before.of + group.middle * group.of) / (before.of + group.of), of: before.of + group.of });
    }
    groups.push(group);
  }
  return groups.flatMap(({ middle, of }) => Array.from({ length: of }, (_, i) => middle + (i - (of - 1) / 2) * room));
}
