// Where K's coffees grew, for the map on the Beans tab. Only for show: no recipe uses it.
import { BLEND, glossary, originAltitudes } from '../parser/glossary';
import { plain } from '../parser/variety';
import type { Bean } from '../storage/types';
import type { Point } from './worldDots';

export type RegionId = 'central' | 'south' | 'africa' | 'asia';
type Side = 'start' | 'middle' | 'end';
export interface Place {
  name: string; // as K picks it in the form. Vietnam is one place, whatever grows there
  dots: string; // its letter in worldDots.ts
  at: Point; // where most of its coffee grows
  region: RegionId;
  label: [x: number, y: number, side: Side, line?: true]; // where its name stands on the map of its region, inside FRAME, and whether a line leads there
}

// What a map shows: the point in its middle, and how large a degree is.
export interface View { centre: Point; scale: number }
export const FRAME = { width: 360, height: 230 };

export const REGIONS: Record<RegionId | 'world', { name: string; view: View }> = {
  world: { name: 'World', view: { centre: [25, 6], scale: 1.17 } },
  central: { name: 'Central America', view: { centre: [-90, -13.5], scale: 9 } },
  south: { name: 'South America', view: { centre: [-60, 10], scale: 4.6 } },
  africa: { name: 'Africa and Arabia', view: { centre: [37, -4], scale: 7 } },
  asia: { name: 'Asia and the Pacific', view: { centre: [110, -6], scale: 4.1 } },
};

const place = (region: RegionId, name: string, dots: string, at: Point, label: Place['label']): Place => ({ name, dots, at, region, label });
export const PLACES: Place[] = [
  place('central', 'Mexico', 'm', [-93.5, -17], [132, 62, 'end', true]),
  place('central', 'Guatemala', 'g', [-90.6, -15.3], [146, 122, 'end', true]),
  place('central', 'El Salvador', 's', [-89.3, -13.9], [160, 146, 'end', true]),
  place('central', 'Honduras', 'h', [-88, -14.7], [216, 74, 'start', true]),
  place('central', 'Nicaragua', 'n', [-86, -13.3], [238, 108, 'start', true]),
  place('central', 'Costa Rica', 'c', [-84, -9.7], [214, 176, 'end', true]),
  place('central', 'Panama', 'p', [-82.4, -8.8], [262, 192, 'middle', true]),
  place('south', 'Colombia', 'C', [-75.8, -3.5], [92, 46, 'end']),
  place('south', 'Ecuador', 'E', [-79, 2.5], [78, 85, 'end']),
  place('south', 'Peru', 'P', [-77, 8], [86, 118, 'end']),
  place('south', 'Bolivia', 'B', [-67.6, 16], [108, 168, 'end', true]),
  place('south', 'Brazil', 'Z', [-46.3, 20.8], [258, 170, 'start']),
  place('africa', 'Ethiopia', 'e', [38.3, -6.6], [258, 88, 'start']),
  place('africa', 'Kenya', 'k', [37.2, 0.6], [216, 150, 'start']),
  place('africa', 'Uganda', 'u', [32.8, -1], [136, 130, 'end']),
  place('africa', 'Rwanda', 'r', [29.6, 2.1], [112, 155, 'end']),
  place('africa', 'Burundi', 'b', [29.7, 3.2], [112, 174, 'end']),
  place('africa', 'Tanzania', 't', [36, 6], [188, 190, 'start']),
  place('africa', 'Yemen', 'y', [44, -15.3], [244, 41, 'start']),
  place('asia', 'India', 'i', [75.9, -13.1], [44, 112, 'middle']),
  place('asia', 'Myanmar', 'M', [96.8, -21.5], [110, 62, 'end']),
  place('asia', 'Thailand', 'T', [99.4, -19.1], [116, 92, 'end', true]),
  place('asia', 'Laos', 'L', [105, -17.2], [186, 58, 'start', true]),
  place('asia', 'Vietnam', 'V', [108.2, -13.3], [188, 98, 'start']),
  place('asia', 'China (Yunnan)', 'Y', [100.6, -24.5], [142, 24, 'middle']),
  place('asia', 'Philippines', 'F', [121, -16.8], [240, 75, 'start']),
  place('asia', 'Indonesia (Sumatra)', 'S', [99.6, -1.6], [122, 146, 'end']),
  place('asia', 'Indonesia (Java)', 'J', [111, 7.4], [184, 196, 'middle', true]),
  place('asia', 'Indonesia (Sulawesi)', 'W', [120.2, 3.2], [236, 146, 'start', true]),
  place('asia', 'Papua New Guinea', 'G', [144.6, 6], [294, 196, 'middle', true]),
];

const country = (name: string) => name.replace(/ \(.*/, '');
export const placeOf = (origin: string): Place | undefined => PLACES.find((p) => p.name === origin) ?? PLACES.find((p) => country(p.name) === country(origin));
export const shortName = ({ name }: Place): string => name.match(/\((.*)\)/)?.[1] ?? name;

export interface Grown<T> { lit: Map<string, T[]>; blends: T[]; elsewhere: T[]; unknown: T[] }
export function grown<T extends { bean: Pick<Bean, 'origin_country'> }>(coffees: T[]): Grown<T> {
  const g: Grown<T> = { lit: new Map(), blends: [], elsewhere: [], unknown: [] };
  for (const coffee of coffees) {
    const origin = coffee.bean.origin_country;
    const at = origin && placeOf(origin);
    if (at) g.lit.set(at.name, [...(g.lit.get(at.name) ?? []), coffee]);
    else (origin === null ? g.unknown : origin === BLEND ? g.blends : g.elsewhere).push(coffee);
  }
  return g;
}

// What the app knows of a place, for when K looks for a coffee from there: regions that
// can stand on a bag, and how high it grows. Both from bean_glossary.json.
const REGIONS_SHOWN = 4;
export function about(p: Place): { regions: string[]; metres: [number, number] } {
  const origins = Object.entries(originAltitudes(glossary)).filter(([name]) => placeOf(name) === p);
  const seen = new Set<string>();
  const regions = origins.flatMap(([name]) => {
    const names = (glossary.origin_regions as Record<string, string[] | string>)[name];
    return Array.isArray(names) ? names : [];
  }).filter((name) => {
    const same = plain(name).toLowerCase().replace(/[aeiou\s]/g, '').replace(/(.)\1/g, '$1'); // Haraz and Haraaz, Sidama and Sidamo
    return /^[a-z' -]+$/i.test(plain(name)) && !seen.has(same) && !!seen.add(same);
  });
  return { regions: regions.slice(0, REGIONS_SHOWN), metres: [Math.min(...origins.map(([, [low]]) => low)), Math.max(...origins.map(([, [, high]]) => high))] };
}

export const onMap = ([x, y]: Point, { centre, scale }: View): Point => [FRAME.width / 2 + (x - centre[0]) * scale, FRAME.height / 2 + (y - centre[1]) * scale];
const REACH = 46; // how far from a place a tap can be, in the units of FRAME
export function nearest([x, y]: Point, view: View, region?: RegionId): Place | undefined {
  const away = (p: Place) => {
    const [px, py] = onMap(p.at, view);
    return Math.hypot(px - x, py - y);
  };
  const [first] = PLACES.filter((p) => !region || p.region === region).sort((a, b) => away(a) - away(b));
  return away(first) <= REACH ? first : undefined;
}
