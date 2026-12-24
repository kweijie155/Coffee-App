// Coffee varieties: the list to pick from, and reading them off a label. All of
// it comes from bean_glossary.json. A bean keeps its varieties as one line of
// text, "Heirloom, 74110", so older bags and backups still fit.
import { glossary, type Glossary } from './glossary';
import { findWords, type Hit } from './match';

export const varietyGroups = (g: Glossary = glossary) => Object.entries(g.varieties.groups).map(([label, names]) => ({ label, names }));

// "Gesha (Geisha)", so it can be found under either name.
export function varietyLabel(name: string, g: Glossary = glossary): string {
  const other = (g.varieties.other_name as Record<string, string>)[name];
  return other ? `${name} (${other})` : name;
}

// The ones usually seen from an origin, to offer first.
export function varietiesFor(origin: string, g: Glossary = glossary): string[] {
  return (g.varieties.common_by_origin as Record<string, string[]>)[origin] ?? g.varieties.common;
}

// "Catuaí" and "Catuai" are the same. Every letter keeps its place, so a match
// can still be quoted from the label.
export const plain = (text: string) => text.replace(/\p{Script=Latin}/gu, (c) => c.normalize('NFD')[0]);
const key = (text: string) => plain(text.trim().toLowerCase());

// Every way to write a variety, and its name in the list.
function spellings(g: Glossary): Map<string, string> {
  const out = new Map<string, string>();
  for (const { names } of varietyGroups(g)) for (const name of names) out.set(key(name), name);
  for (const [name, words] of Object.entries(g.varieties.also_written)) for (const w of words) out.set(key(w), name);
  return out;
}

const unique = <T>(list: T[]) => [...new Set(list)];

// A printed list, split into the varieties we know and the rest as it was written.
export function splitVarieties(text: string, g: Glossary = glossary): { known: string[]; other: string } {
  const names = spellings(g);
  const parts = text.split(/[,;/&+、，]|\s+and\s+/i).map((p) => p.trim()).filter(Boolean);
  return {
    known: unique(parts.flatMap((p) => names.get(key(p)) ?? [])),
    other: parts.filter((p) => !names.has(key(p))).join(', '),
  };
}

export function joinVarieties(picked: string[], typed: string, g: Glossary = glossary): string {
  const { known, other } = splitVarieties(typed, g);
  return unique([...picked, ...(other ? [other] : []), ...known]).join(', ');
}

// Varieties anywhere on a label, except words that also mean something else.
export function findVarieties(text: string, g: Glossary = glossary): { names: string[]; hits: Hit[] } {
  const names = spellings(g);
  const unclear = new Set(g.varieties.needs_label.words);
  const hits = findWords(plain(text), [...names.keys()]).filter((h) => !unclear.has(h.word));
  return { names: unique(hits.map((h) => names.get(h.word)!)), hits };
}
