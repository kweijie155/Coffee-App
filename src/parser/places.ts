// Where a coffee grew: the origin from the app's list, and the region in it.
import { originAltitudes, type Glossary } from './glossary';
import { findWords, labelledValues, type Hit } from './match';
import { isName, labelledNames, nameCase, type Name } from './names';
import { findVarieties, plain } from './variety';

type Place = { country: string; origin?: string };

// Every way to write a country, and the origins it can mean. "Sumatra" names one
// origin, "Indonesia" could be any of three.
export function originWords(g: Glossary): Map<string, Place> {
  const out = new Map<string, Place>();
  const origins = Object.keys(originAltitudes(g)).map((name) => {
    const [, country, detail] = name.match(/^(.*?)(?: \((.*)\))?$/)!;
    return { name, country, detail };
  });
  for (const { name, country, detail } of origins) {
    out.set(country, origins.filter((o) => o.country === country).length === 1 ? { country, origin: name } : { country });
    if (detail && detail !== 'arabica' && !(detail in g.species_flags)) out.set(detail, { country, origin: name });
  }
  for (const [name, words] of Object.entries(g.origin_also_written)) {
    if (!Array.isArray(words)) continue;
    const of = origins.find((o) => o.name === name);
    for (const w of words) out.set(w, of ? { country: of.country, origin: name } : { country: name });
  }
  return out;
}

// Well-known regions, and the origin each is in.
export function regionWords(g: Glossary): Map<string, string> {
  return new Map(Object.entries(g.origin_regions).flatMap(([origin, names]) => (Array.isArray(names) ? names.map((n) => [n, origin] as const) : [])));
}

function knownRegions(text: string, g: Glossary): { name: string; origin: string; hit: Hit }[] {
  const regions = new Map([...regionWords(g)].map(([name, origin]) => [plain(name).toLowerCase(), { name, origin }]));
  return findWords(plain(text), [...regions.keys()]).map((hit) => ({ ...regions.get(hit.word)!, hit }));
}

// The origins named in the text with the words that name them, and the countries
// that could be more than one origin.
export function readOrigins(text: string, species: Set<string>, g: Glossary): { found: Map<string, Hit>; unclear: Map<string, Hit> } {
  const words = originWords(g);
  const found = new Map<string, Hit>();
  const unclear = new Map<string, Hit>();
  const names = Object.keys(originAltitudes(g));
  for (const hit of findWords(text, [...words.keys()])) {
    const { country, origin } = words.get(hit.word)!;
    const bySpecies = names.filter((n) => [...species].some((s) => n === `${country} (${s})`));
    const name = origin ?? (bySpecies.length === 1 ? bySpecies[0] : undefined);
    if (name) found.set(name, found.get(name) ?? hit);
    else unclear.set(country, unclear.get(country) ?? hit);
  }
  // A well-known region settles which one, or names it when no country is printed.
  const regions = knownRegions(text, g);
  for (const country of unclear.keys()) {
    const region = regions.find((r) => r.origin.startsWith(`${country} (`));
    if (region) found.set(region.origin, region.hit);
  }
  if (found.size === 0 && unclear.size === 0 && new Set(regions.map((r) => r.origin)).size === 1) found.set(regions[0].origin, regions[0].hit);
  for (const country of [...unclear.keys()]) if ([...found.keys()].some((name) => name.startsWith(country))) unclear.delete(country);
  return { found, unclear };
}

const SEPARATOR = /\s*[,/|\u00b7\u2022>+&]\s*|\s+[-\u2013\u2014]\s+/;

// "Colombia - Huila - Pitalito" without the country. Parts that say something
// else about the coffee (washed, SL28, 1900 m) are left out, unless K's label
// calls the whole line the region.
function besideCountry(line: string, labelled: boolean, g: Glossary): string | undefined {
  const words = [...originWords(g).keys()];
  const notPlaces = [
    ...Object.values(g.process).flat(), ...Object.values(g.roast_words).filter(Array.isArray).flat(), ...g.names.ordinary_words, ...g.names.farm_words, ...g.names.roaster_words, ...g.names.roaster_words_last,
    ...Object.values(g.tasting_note_priors).filter(Array.isArray).flat(), ...Object.values(g.species_flags).filter(Array.isArray).flat(),
  ];
  const parts: { text: string; start: number; end: number }[] = [];
  let at = 0;
  for (const text of line.split(SEPARATOR)) {
    const start = line.indexOf(text, at);
    parts.push({ text: text.trim(), start, end: start + text.length });
    at = start + text.length;
  }
  const isCountry = (text: string) => text !== '' && findWords(text, words).reduceRight((t, h) => t.slice(0, h.start) + t.slice(h.end), text).trim() === '';
  if (!labelled && !parts.some((p) => isCountry(p.text))) return undefined;
  const isPlace = (text: string) => /^[\p{L}\p{M}'\u2019. -]+$/u.test(text) && text.split(/\s+/).length <= 4 && findWords(text, [...notPlaces, ...words]).length === 0 && findVarieties(text, g).names.length === 0;
  const kept = parts.filter((p) => p.text && !isCountry(p.text) && (labelled || isPlace(p.text)));
  if (kept.length === 0) return undefined;
  const together = parts.indexOf(kept.at(-1)!) - parts.indexOf(kept[0]) === kept.length - 1;
  return together ? line.slice(kept[0].start, kept.at(-1)!.end) : kept.map((p) => p.text).join(', ');
}

export function readRegion(text: string, g: Glossary): Name | undefined {
  const [named] = labelledNames(text, g.field_labels.region, g);
  const labelled = named && besideCountry(named.value, true, g);
  if (labelled) return { ...named, value: labelled };

  const all = Object.values(g.field_labels).flat();
  const lines = labelledValues(text, g.field_labels.origin, all).map((v) => ({ ...v, how: 'labelled_field' as const }));
  let start = 0;
  const plainLines = text.split('\n').map((line) => {
    const from = start;
    start += line.length + 1;
    return { value: line, start: from, end: from + line.length, how: 'found_in_text' as const };
  });
  for (const line of [...lines, ...plainLines.filter((l) => !l.value.includes(':'))]) {
    const value = isName(line.value, g) ? besideCountry(line.value.trim(), false, g) : undefined;
    if (value) return { ...line, value: nameCase(value) };
  }
  const [known] = knownRegions(text, g);
  return known && { value: known.name, how: 'found_in_text', start: known.hit.start, end: known.hit.end };
}
