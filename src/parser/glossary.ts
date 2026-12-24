// The label words and matching rules the parser uses (bean_glossary.json).
import glossaryJson from '../../docs/knowledge-bank/data/bean_glossary.json';
import type { RoastClass } from '../engine';

export const glossary = glossaryJson;
export type Glossary = typeof glossaryJson;
export type Market = keyof Glossary['date_rules']['default_order_by_market'];

// "Variety: not printed", "Grinder: n/a"
export function saysNothing(value: string, g: Glossary = glossary): boolean {
  const words = value.toLowerCase().replace(/^[\s(]+|[\s).]+$/g, '');
  return !words || g.matching_rules.no_value.some((w) => words === w || (w.startsWith('not ') && words.startsWith(`${w} `)));
}

export const ROAST_CLASSES: RoastClass[] = ['very_light', 'light', 'medium_light', 'medium', 'medium_dark', 'dark'];

export const BLEND = 'Blend / several origins';
export const OTHER = 'Other';

export type AltitudeRange = [number, number];

// Every origin the glossary has a typical altitude for.
export function originAltitudes(g: Glossary = glossary): Record<string, AltitudeRange> {
  const entries = Object.entries(g.origin_altitude_defaults_masl).filter(([, v]) => Array.isArray(v));
  return Object.fromEntries(entries) as Record<string, AltitudeRange>;
}

// The species an origin pre-ticks, if any.
export function speciesForOrigin(origin: string, g: Glossary = glossary): string[] | null {
  const hint = (g.origin_species_hint as Record<string, string[] | string>)[origin];
  return Array.isArray(hint) ? hint : null;
}

// The roast level that most of the tasting notes point to, or null when they
// don't lean either way. Only ever shown as a hint.
export function roastFromNotes(notes: string, g: Glossary = glossary): RoastClass | null {
  let rest = ` ${notes.toLowerCase()} `;
  const all = Object.entries(g.tasting_note_priors)
    .filter(([, words]) => Array.isArray(words))
    .flatMap(([roast, words]) => (words as string[]).map((word) => ({ roast, word })))
    .sort((a, b) => b.word.length - a.word.length); // "dark chocolate" before "chocolate"
  const votes: Record<string, number> = {};
  for (const { roast, word } of all) {
    const hit = new RegExp(`(?<![\\p{L}])${word}(?![\\p{L}])`, 'u');
    if (!hit.test(rest)) continue;
    votes[roast] = (votes[roast] ?? 0) + 1;
    rest = rest.replace(hit, ' ');
  }
  const ranked = Object.entries(votes).sort((a, b) => b[1] - a[1]);
  if (ranked.length === 0 || ranked[0][1] === ranked[1]?.[1]) return null;
  return ranked[0][0] as RoastClass;
}
