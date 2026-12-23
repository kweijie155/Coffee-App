// Who roasted it, what it is called and who grew it. Labels come first; a roaster
// is also known by its words ("... Coffee Roasters").
import type { Glossary } from './glossary';
import { findWords, labelledValues, withColon } from './match';
import { originWords, regionWords } from './places';

export type How = 'labelled_field' | 'found_in_text' | 'alone'; // keys of paste_confidence
export interface Name {
  value: string;
  how: How;
  start: number;
  end: number;
}

const GRADE = /^(?:A{1,3}|AB|PB|TT|I{1,3}|IV|VI{0,3})$/;

// "PAPER BOAT ROASTERS" reads better as "Paper Boat Roasters". Grades (AA) and
// anything with a number (SL28) stay as printed.
export function nameCase(text: string): string {
  if (text !== text.toUpperCase()) return text;
  return text.replace(/[\p{L}\p{M}\p{N}'\u2019]+/gu, (w) => (/\d/.test(w) || GRADE.test(w) ? w : w[0] + w.slice(1).toLowerCase()));
}

const letters = (text: string) => /\p{L}/u.test(text);
const without = (text: string, words: string[]) => findWords(text, words).reduceRight((t, h) => t.slice(0, h.start) + t.slice(h.end), text);
// What is left of a roaster's name without the words that many of them have, so
// "PAPER BOAT ROASTERS" and "Paper Boat" turn out to be the same one.
export const bareName = (name: string, g: Glossary): string =>
  without(without(name, g.names.roaster_words), g.names.roaster_words_last).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const AMOUNT = /^\d+(?:[.,]\d+)?\s*(?:kg|g|gr|grams?|ml|l|oz|%)\b/i;

// A labelled value that can be a name: "Coffee: 15 g" and "Region: unknown" are not.
export function isName(value: string, g: Glossary): boolean {
  return letters(value) && !AMOUNT.test(value) && !g.matching_rules.no_value.includes(value.toLowerCase());
}

// "Label: value", where the value isn't cut at a word that only looks like a
// label, and isn't the next label because this one was left empty.
export function labelledNames(text: string, labels: string[], g: Glossary): Name[] {
  const all = Object.values(g.field_labels).flat();
  const others = withColon(all.filter((l) => !labels.includes(l)));
  return labelledValues(text, labels, others)
    .filter((v) => isName(v.value, g) && !findWords(v.value, all.map((l) => l.replace(/:$/, ''))).some((h) => h.start === 0 && /^\s*:/.test(v.value.slice(h.end))))
    .map((v) => ({ ...v, value: nameCase(v.value), how: 'labelled_field' as const }));
}

function readRoaster(text: string, g: Glossary): Name | undefined {
  const { roaster_words, roaster_words_last, ordinary_words, max_words } = g.names;
  // "Roasted by Harbour Lane in Singapore", but not "roasted by hand".
  for (const n of labelledNames(text, g.field_labels.roaster, g)) {
    const value = n.value.split(/\s+(?:in|at|on|for|with)\s+/i)[0];
    if (letters(without(value, ordinary_words))) return { ...n, value, end: n.start + value.length };
  }
  const coffeeWords = [...Object.values(g.process).flat(), ...Object.values(g.roast_words).filter(Array.isArray).flat()];
  const places = [...originWords(g).keys(), ...regionWords(g).keys()];
  let start = 0;
  let before: { line: string; start: number } | undefined; // the last line with text
  let maybe: Name | undefined;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const at = { line, start: start + raw.indexOf(line) };
    start += raw.length + 1;
    if (!line) continue;
    const previous = before;
    before = at;
    if (line.split(/\s+/).length > max_words || /[,:;!?]|\.\s*$(?<!co\.)/i.test(line)) continue;
    const found = (value: string, how: How, from = at.start): Name => ({ value: nameCase(value), how, start: from, end: at.start + line.length });
    const words = findWords(line, roaster_words);
    if (words.length > 0) {
      const rest = without(without(line, roaster_words), [...ordinary_words, ...roaster_words_last]);
      if (letters(rest)) return found(line, 'found_in_text');
      // "SALTWIND" above "COFFEE ROASTERS".
      const name = previous?.line;
      if (name && name.split(/\s+/).length < max_words && !/[\d,:;]/.test(name) && findWords(name, places).length === 0 && letters(without(name, [...ordinary_words, ...coffeeWords]))) {
        return found(`${name} ${line}`, 'alone', previous!.start);
      }
    }
    // "LOW TIDE COFFEE": in capitals, and with nothing but a name before the word.
    const last = findWords(line, roaster_words_last).at(-1);
    if (maybe || last?.end !== line.length || /(?<![\p{L}\p{N}'\u2019])\p{Ll}/u.test(line)) continue;
    const name = line.slice(0, last.start);
    if (findWords(name, [...ordinary_words, ...places]).length === 0 && letters(without(name, coffeeWords))) maybe = found(line, 'alone');
  }
  return maybe;
}

export function readNames(text: string, g: Glossary): { roaster?: Name; coffee_name?: Name; producer?: Name } {
  return {
    roaster: readRoaster(text, g),
    coffee_name: labelledNames(text, g.field_labels.coffee_name, g)[0],
    producer: labelledNames(text, g.field_labels.producer, g)[0],
  };
}
