// Numbers with a unit in the text of a recipe: grams, degrees, times, ratios.
import { pyRound, type Rules } from '../engine';
import { glossary } from './glossary';
import { mask } from './match';

export interface Quantity {
  type: 'mass' | 'temp' | 'time' | 'ratio';
  low: number; // grams, °C, seconds, or grams of water for one of coffee
  high: number;
  start: number;
  end: number;
}

const N = '\\d+(?:\\.\\d+)?';
const TO = '(?:\\s*-\\s*|\\s+to\\s+)';
const LATIN = '[\\p{Script=Latin}\\d]';
const OVER = `(?!${LATIN})`; // Chinese and Japanese go on without a space
export const GRAMS = `(?:(?:g|gr|grams?|ml|cc)${OVER}|\u516c?\u514b)`;
const SECONDS = `(?:(?:s|secs?|seconds?)${OVER}|\u79d2)`;
const MINUTES = `(?:(?:mins?|minutes?)${OVER}|\u5206)`;
const CLOCK = '\\d{1,2}:[0-5]\\d';

// --- The words around a number -------------------------------------------------

const { note: _, tag: __, ...LABELS } = glossary.recipe_labels;
export type Label = keyof typeof LABELS;
const KEYS = Object.keys(LABELS) as Label[];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const oneOf = (words: string[]) => `(?:${[...words].sort((a, b) => b.length - a.length).map((w) => escape(w).replace(/\s+/g, '\\s+')).join('|')})`;
const ABOUT = '(?:(?:is|of|about|around|approx\\.?|ca\\.?)\\s+)*';

const only = Object.fromEntries(KEYS.map((k) => [k, new RegExp(`^${oneOf(LABELS[k])}\\s*:?$`, 'iu')])) as Record<Label, RegExp>;
const ahead = Object.fromEntries(KEYS.map((k) => [k, new RegExp(`(?<!${LATIN})${oneOf(LABELS[k])}\\s*[:=-]?\\s*${ABOUT}$`, 'iu')])) as Record<Label, RegExp>;
const unitless = Object.fromEntries(KEYS.map((k) => [k, new RegExp(`(?<!${LATIN})${oneOf(LABELS[k])}\\s*[:=]?\\s*${ABOUT}(${N})(?:${TO}(${N}))?(?=\\s*(?:$|[,;|/\\n]))`, 'imu')])) as Record<Label, RegExp>;
const SIDES = new Map([...LABELS.dose.map((w) => [w, 'dose'] as const), ...LABELS.out.map((w) => [w, 'out'] as const), ['espresso', 'out'] as const]);
const behind = new RegExp(`^\\s*(?:(?:of|the|a|ground|freshly|finely|coarsely|fresh|hot|filtered|boiling|total|brew|liquid)\\s+)*(${oneOf([...SIDES.keys()])})${OVER}(.*)`, 'iu');

// What a line with nothing else can name: "DOSE".
export const labelsAlone = (line: string): Label[] => KEYS.filter((k) => only[k].test(line));
export const labelAhead = (text: string, start: number, label: Label): boolean => ahead[label].test(text.slice(0, start));

// "18 g in", "250 g of water". Not "in" as in "42 g in 28 s" or "18 g in a V60".
export function sideBehind(text: string, end: number): 'dose' | 'out' | null {
  const [, word, rest] = text.slice(end).match(behind) ?? [];
  if (word === undefined || (/^in$/i.test(word) && /^\s*(?:\d|an?\b|the\b|about\b|around\b|under\b)/i.test(rest))) return null;
  return SIDES.get(word.toLowerCase().replace(/\s+/g, ' ')) ?? null;
}

// "Temperature: 94", with no unit.
export function withoutUnit(text: string, label: Label): [number, number] | null {
  const [, low, high = low] = text.match(unitless[label]) ?? [];
  return low === undefined ? null : [Number(low), Number(high)];
}

// --- The numbers -------------------------------------------------------------------

const within = (x: number, [low, high]: number[]) => x >= low && x <= high;
export { within };

export function quantities(text: string, { conv: { plausible } }: Rules): Quantity[] {
  const found: Quantity[] = [];
  let rest = text;
  const each = (pattern: string, read: (m: RegExpExecArray) => void) => {
    for (const m of [...rest.matchAll(new RegExp(pattern, 'giu'))]) read(m);
  };
  const add = (type: Quantity['type'], low: number, high: number, start: number, length: number) => {
    found.push({ type, low, high, start, end: start + length });
    rest = mask(rest, start, start + length);
  };

  // 60 g for each litre
  each(`(?<![\\d.])(${N})\\s*g\\s*(?:/|per)\\s*(?:l|lit(?:er|re)s?)${OVER}`, (m) => {
    const ratio = pyRound(1000 / Number(m[1]), 1);
    add('ratio', ratio, ratio, m.index, m[0].length);
  });

  // 1:16 is a ratio and 3:00 a time. A second number makes a range.
  const ratios = [plausible.espresso.ratio[0], plausible.filter.ratio[1]];
  const isRatio = (one: string, x: string) => one === '1' && !/^0/.test(x) && within(Number(x), ratios);
  const clock = (m: string, s: string) => (/^[0-5]\d$/.test(s) ? Number(m) * 60 + Number(s) : null);
  each(`(?<![\\p{L}\\d.:/])(\\d{1,2})\\s?:\\s?(${N})(?:${TO}(?:(\\d{1,2})\\s?:\\s?)?(${N}))?(?![\\d:])(?!\\s*${GRAMS})`, (m) => {
    const [whole, a, b, c = '1', d] = m;
    const asTime = labelAhead(text, m.index, 'time');
    if (!asTime && isRatio(a, b) && (d === undefined || isRatio(c, d))) add('ratio', Number(b), Number(d ?? b), m.index, whole.length);
    else if (!asTime && b === '1' && labelAhead(text, m.index, 'ratio')) add('ratio', Number(a), Number(a), m.index, whole.length);
    else if (clock(a, b) !== null) add('time', clock(a, b)!, (d === undefined ? null : clock(c, d)) ?? clock(a, b)!, m.index, whole.length);
    else if (d === undefined && within(Number(b) / Number(a), plausible.filter.ratio)) {
      // 15:250, in grams
      add('mass', Number(a), Number(a), m.index, a.length);
      add('mass', Number(b), Number(b), m.index + whole.length - b.length, b.length);
    }
  });

  const celsius = (x: number, unit: string | undefined) => (unit?.toLowerCase() === 'f' || (!unit && x > 100) ? ((x - 32) * 5) / 9 : x);
  each(`(?<![\\d.:])(${N})(?:\\s*°?\\s*[cf]?${TO}(${N}))?\\s*(?:°\\s*([cf])?|deg(?:rees?)?\\s*([cf])?(?:elsius|ahrenheit)?|([cf])|\u5ea6)${OVER}`, (m) => {
    const unit = m[3] ?? m[4] ?? m[5];
    const [low, high] = [m[1], m[2] ?? m[1]].map((x) => celsius(Number(x), unit));
    if (within(low, plausible.temp_c) && within(high, plausible.temp_c)) add('temp', low, high, m.index, m[0].length);
  });

  each(`(?<![\\d.:])(${N})(?:\\s*(${GRAMS})?${TO}(${N}))?\\s*${GRAMS}`, (m) => {
    const [low, high] = [Number(m[1]), Number(m[3] ?? m[1])];
    // "18 g - 40 g" is what goes in and what comes out, "36-40 g" a range.
    if (m[2] && high / low >= plausible.espresso.ratio[0] && high !== low) {
      const second = m[0].lastIndexOf(m[3]);
      add('mass', low, low, m.index, m[1].length);
      add('mass', high, high, m.index + second, m[0].length - second);
    } else add('mass', low, high, m.index, m[0].length);
  });

  for (const [unit, seconds] of [[SECONDS, 1], [MINUTES, 60]] as const) {
    each(`(?<![\\d.:])(${N})(?:\\s*${unit}?${TO}(${N}))?\\s*${unit}`, (m) => add('time', Number(m[1]) * seconds, Number(m[2] ?? m[1]) * seconds, m.index, m[0].length));
  }
  return found.sort((a, b) => a.start - b.start);
}

// One spelling for the marks people use: dashes, arrows, quotes, "2 min 45 s".
export const oneSpelling = (text: string): string =>
  text.normalize('NFKC')
    .replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/\u2236/g, ':')
    .replace(/\s*(?:->|=>|[\u2192\u27a1\u279c\u279d])\ufe0f?\s*/g, ' > ')
    .replace(/[\u2018\u2019\u2032]/g, "'").replace(/[\u201c\u201d\u2033]/g, '"').replace(/''/g, '"')
    .replace(/(?<!\d)~\s*(?=\d)/g, '').replace(/(\d)\s*~\s*(?=\d)/g, '$1-')
    .replace(/(\d),(\d{1,2})(?!\d)/g, '$1.$2')
    .replace(new RegExp(`(\\d{1,2})\\s*(?:m${OVER}|m(?=\\d)|min(?=\\d)|${MINUTES})\\s*(?:and\\s+)?(\\d{1,2})\\s*${SECONDS}`, 'giu'), (_all, m: string, s: string) => `${m}:${s.padStart(2, '0')}`)
    .replace(/(\d{1,2})\s*'\s*(\d{2})(?:"|(?!\d))/g, '$1:$2')
    .replace(/(\d)\s*"/g, '$1 s');

export { CLOCK, N, TO };
