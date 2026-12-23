// Letters the reader mixes up on a label: "R0AST DATE", "medium 1ight". Only
// changed when the result is a word the glossary knows, so "SL28" stays "SL28".
import { MONTHS } from '../lib/dates';
import { glossary, type Glossary } from '../parser/glossary';
import { plain } from '../parser/variety';

const strings = (value: unknown): string[] => (typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(strings) : []);
const labelsOf = (g: Glossary) => Object.values(g.field_labels).flat().map((l) => l.replace(/:$/, ''));

let known: { of: Glossary; words: Set<string> } | undefined;
function vocabulary(g: Glossary): Set<string> {
  if (known?.of === g) return known.words;
  const { note: _, ...recipe } = g.recipe_labels;
  const lists = [labelsOf(g), g.process, g.roast_words, g.matching_rules.roast_context_words, g.varieties.groups, g.origin_regions, Object.keys(g.origin_altitude_defaults_masl), g.tasting_note_priors, g.names, recipe, MONTHS, MONTHS.map((m) => m.slice(0, 3))];
  const words = new Set(strings(lists).flatMap((s) => plain(s.toLowerCase()).split(/[^\p{L}]+/u)).filter((w) => w.length >= 3));
  known = { of: g, words };
  return words;
}

const LOOKS_LIKE: Record<string, string[]> = { '0': ['o'], '1': ['l', 'i'], '5': ['s'], '|': ['l', 'i'], '!': ['i', 'l'] };

function word(token: string, words: Set<string>): string {
  if (!/\p{Script=Latin}/u.test(token) || !/[015|!]/.test(token)) return token;
  const upper = !/\p{Ll}/u.test(token);
  let options = [''];
  for (const c of token) options = options.flatMap((o) => (LOOKS_LIKE[c] ?? [c]).map((x) => o + (LOOKS_LIKE[c] && upper ? x.toUpperCase() : x))).slice(0, 64);
  return options.find((o) => words.has(plain(o.toLowerCase()))) ?? token;
}

// How many letters differ, counting a missing or extra one.
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next.push(Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[b.length];
}

// "Roost level:" is "Roast level:". A colon follows, so it must be a label.
function label(text: string, labels: string[]): string {
  const name = text.toLowerCase();
  if (labels.includes(name)) return text;
  const latin = /\p{Script=Latin}/u.test(name);
  const allowed = latin ? (name.length >= 10 ? 2 : name.length >= 5 ? 1 : 0) : name.length >= 3 ? 1 : 0;
  const near = labels.map((l) => ({ l, d: distance(name, l) })).filter((x) => x.d <= allowed).sort((a, b) => a.d - b.d);
  if (near.length === 0 || near[0].d === near[1]?.d) return text;
  const { l } = near[0];
  return text === text.toUpperCase() && latin ? l.toUpperCase() : /^\p{Lu}/u.test(text) ? l[0].toUpperCase() + l.slice(1) : l;
}

export function tidy(line: string, g: Glossary = glossary): string {
  const words = vocabulary(g);
  const labels = labelsOf(g);
  return line
    .replace(/(?<=\d)[oO](?=\d)/g, '0')
    .replace(/(?<=\d\s?)m\.\s?a\.\s?[s5]\.\s?[l1i|]\.?(?![\p{L}\d])/iu, 'm.a.s.l.')
    .replace(/\b(\d{2,4}) 9\s?g\b/i, '$1 g') // "250 g" with the space read twice
    .replace(/\u73c8\u5561/g, '\u73c8\u7432') // half Chinese, half Japanese: Japanese for coffee
    .replace(/[\p{L}\d|!]+/gu, (t) => word(t, words))
    .replace(/(?<=^|\s{3,})([\p{L}\p{M}][\p{L}\p{M} ]*)(?=\s*[:：])/gu, (t) => label(t, labels));
}
