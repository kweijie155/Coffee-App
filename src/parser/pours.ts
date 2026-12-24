// The steps of a brew recipe: "0:45 Pour to 150 g".
import type { FoundStep, Rules } from '../engine';
import { CLOCK, GRAMS, N, TO } from './quantities';

const HANDS = '(?:pour|bloom|add|fill|top up|swirl|stir|spin|tap|shake|wet|saturate)';
const ACTION = new RegExp(`\\b(?:${HANDS}|wait|steep|clos|open|releas|drain|draw ?down|flip|press|push|plunge|lift|place|put|start|turn|pre-?\\s?infus|ramp|pressur|pump|\\d+(?:\\.\\d+)? ?bar\\b)`, 'i');
const BY_HAND = new RegExp(`\\b${HANDS}`, 'i');
const DONE = /\b(?:done|finish|finished|finishes|ends?|completed?|drained|dry|enjoy|serve|remove|total)\b/i;
const OPEN = /\b(?:open|releas)|\b(?:press|push|flip)\w*\b.*\b(?:switch|lever|button|valve)\b|\b(?:place|put|set|sit)\b.*\bon\b.*\b(?:server|cup|mug|carafe|decanter|jug)\b/i;
const CLOSED = /\bclos/i;
const ASIDE = /\s*\(valve (open|closed)\)/i; // the app's own form, when the words don't say it
const DRAINS = /\b(?:drain|draw ?down)/i;

const SHORT = `(?:${CLOCK}|\\d{1,3}\\s*s(?:ec\\w*)?\\b)`;
// "0:45 - 1:15: Pour", "[0:45] Pour", "At 45 s, pour". Seconds need a mark
// behind them: "30 s bloom" says how long it takes.
const STAMP = new RegExp(`^(?:step\\s*\\d+\\s*[:.-]?\\s*)?[([]?(?:(?:at|from|t\\s*=|@)\\s*)?(?:(${CLOCK})|(\\d{1,3})\\s*s(?:ec\\w*)?(?=\\s*[)\\]]?\\s*[:|,-]))(?:\\s*(?:-|to|until)\\s*(${SHORT}))?(?:\\s*(?:minutes|mins?|sec|s)\\b)?[)\\]]?\\s*[-:|,.>]*\\s*(.*)$`, 'i');
const STAMP_LAST = new RegExp(`^(.*?\\S)\\s*[,(|-]?\\s*(?:\\bat\\s+|@\\s*)?\\(?(${CLOCK})\\)?\\.?$`, 'i');

// "to 150 g", "another 100 g of water", "(150 g total)"
const AMOUNT = new RegExp(
  `(?<![\\p{L}\\d.])((?:up\\s+)?(?:to|until|till)\\s+|reach\\w*\\s+|=\\s*)?((?:a\\s+)?total\\s+of\\s+)?((?:another|an?\\s+(?:additional|extra|further)|the\\s+(?:remaining|last|rest(?:\\s+of\\s+the)?))\\s+|\\+\\s*)?` +
    `(?:about\\s+|around\\s+|approx\\.?\\s+)?(${N})(?:${TO}(${N}))?\\s*${GRAMS}(?:\\s+(?:of\\s+)?(?:the\\s+|hot\\s+|boiling\\s+|fresh\\s+|bloom(?:ing)?\\s+)*water\\b)?(\\s+more\\b)?(\\s*(?:in\\s+)?total\\b)?`,
  'giu',
);
const COFFEE = new RegExp(`(?:the\\s+)?${N}\\s*${GRAMS}\\s+(?:of\\s+)?(?:ground\\s+)?(?:coffee|beans|grounds)\\b`, 'giu');
const LONGEST = 90; // letters of a step, so it stays readable on the timer

const seconds = (text: string) => (text.includes(':') ? Number(text.split(':')[0]) * 60 + Number(text.split(':')[1]) : parseInt(text, 10));
const upper = (text: string) => text.replace(/^\P{L}*\p{L}/u, (c) => c.toUpperCase());

function cut(text: string): string {
  if (text.length <= LONGEST) return text;
  return `${text.slice(0, LONGEST - 3).replace(/\s+\S*$/, '').replace(/[\s,;:-]+$/, '').replace(/\s(?:and|the|a|of|to)$/, '')}...`;
}

interface Amount {
  g: number;
  how: 'to' | 'more' | null; // null: "Pour 100 g" can be either
}

// The water of a step, and its words with {g} where the scale's number goes.
function read(words: string, first: boolean): { say: string; amount: Amount | null } {
  const text = words.replace(COFFEE, 'the coffee');
  const all = [...text.matchAll(AMOUNT)].map((m) => ({ m, g: m[5] ? (Number(m[4]) + Number(m[5])) / 2 : Number(m[4]), to: Boolean(m[1] || m[2] || m[7]), more: Boolean(m[3] || m[6]) }));
  // "Pour 100 g (150 g)": the larger one is what the scale shows.
  const most = all.length > 1 ? all.reduce((a, b) => (b.g > a.g ? b : a)) : null;
  const one = all.find((x) => x.to) ?? most ?? all[0];
  const tidy = (s: string) => s.replace(/\s*\|\s*/g, ', ').replace(/\(\s*\)|\[\s*\]/g, '').replace(/\s+([,.;:)])/g, '$1').replace(/\s{2,}/g, ' ').replace(/^[\s,.;:)\]-]+|[\s,.;:([-]+$/g, '');
  if (!one) return { say: cut(upper(tidy(text).replace(/\s(?:to|until|with|of)$/i, ''))), amount: null };

  const without = (s: string) => s.replace(AMOUNT, '');
  let before = tidy(without(text.slice(0, one.m.index)).replace(/[\s=(]+$/, ''));
  let after = without(text.slice(one.m.index + one.m[0].length)).replace(/^\s*\)/, '');
  // "150 g | Pour in circles"
  const [, how, then] = before ? [] : (after.match(/^\W*(pour\b[^,.;|]*)(.*)$/i) ?? []);
  if (how) [before, after] = [tidy(how), then];
  let say = `${before.replace(/\s*\b(?:with|using|of|by)$/i, '').replace(/\badd$/i, 'pour') || 'Pour'} to {g}`;
  if (first && /\b(?:with|using)$/i.test(before)) say = `${before} {g}`;
  else if (first && /\b(?:bloom|wet|saturate)[^,.;]*$/i.test(before)) say = `${before} with {g}`;
  else if (first && !before && /^\W*bloom\b/i.test(after)) [say, after] = ['Bloom with {g}', after.replace(/^\W*bloom\b/i, '')];
  return { say: cut(upper(tidy(`${say}${/^[\s,.;]/.test(after) ? '' : ' '}${after}`))), amount: { g: one.g, how: one.to || one === most ? 'to' : one.more ? 'more' : null } };
}

// What the scale shows after each pour. "Pour 60 g" three times adds up, and "50,
// 150, 250" counts on: the one that comes to all the water is right.
function onScale(amounts: Amount[], water: number | null, fits: (g: number) => boolean, room: number): number[] | null {
  const run = (adds: boolean) => {
    let sum = 0;
    return amounts.map(({ g, how }) => (sum = how === 'to' || (how === null && !adds) ? g : sum + g));
  };
  const both = [run(false), run(true)].filter((all) => all.every((g, i) => g > (all[i - 1] ?? 0)));
  const last = (all: number[]) => all.at(-1)!;
  return both.find((all) => water !== null && Math.abs(last(all) - water) <= room) ?? both.find((all) => water === null && fits(last(all))) ?? both[0] ?? null;
}

interface Stamped {
  at: number;
  until: number | null;
  words: string;
  line: string;
}

export interface Pours {
  stamped: Stamped[];
  over: [number, number] | null; // when it has drained
  rest: string[];
}

const hasWater = (words: string) => words.replace(COFFEE, '').search(AMOUNT) >= 0;

// earlier: is there a step before it? "1:16, 15 g" is a ratio and a dose, but
// after "0:45 150 g" it is a pour.
function stampOf(line: string, earlier: boolean): Stamped | null {
  const [, clock, sec, until, words = ''] = line.match(STAMP) ?? [];
  if ((clock ?? sec) !== undefined) {
    const does = ACTION.test(words) || DONE.test(words);
    return does || (hasWater(words) && (earlier || !/^1:[12]\d$/.test(clock ?? ''))) ? { at: clock ? seconds(clock) : Number(sec), until: until ? seconds(until) : null, words, line } : null;
  }
  const [, ahead = '', last] = line.match(STAMP_LAST) ?? [];
  return last && BY_HAND.test(ahead) && hasWater(ahead) && !/\d:\d|[.;]\s/.test(ahead) ? { at: seconds(last), until: null, words: ahead, line } : null;
}

export const isStep = (line: string, before: string[] = []): boolean => stampOf(line, before.some((l) => stampOf(l, false) !== null)) !== null;

// A copied table has its times on lines of their own, above what to do.
export function withTimes(lines: string[]): string[] {
  const alone = new RegExp(`^${CLOCK}$`);
  if (!lines.some((l) => /^0?0:00$/.test(l))) return lines;
  const above = lines.map((l, i) => i > 0 && alone.test(lines[i - 1]) && !alone.test(l));
  return lines.flatMap((l, i) => (above[i] ? [] : above[i + 1] ? [`${l} ${lines[i + 1]}`] : [l]));
}

// Takes the lines with a time and something to do out of the others.
export function findSteps(lines: string[], { conv }: Rules): Pours {
  const stamped: Stamped[] = [];
  const rest: string[] = [];
  let next: number | null = null; // when the pour on the line before is over
  for (const line of lines) {
    const step = stampOf(line, stamped.length > 0);
    // "Bloom with 45 g", and only then a time.
    if (step && stamped.length === 0 && step.at > conv.plausible.first_step_by_s) {
      const bloom = rest.findLastIndex((l) => BY_HAND.test(l) && hasWater(l));
      if (bloom >= 0) stamped.push({ at: 0, until: null, words: rest[bloom], line: rest.splice(bloom, 1)[0] });
    }
    // "Then pour the remaining 200 g", after one that takes 30 seconds.
    const then: Stamped | null = step ?? (next !== null && BY_HAND.test(line) && hasWater(line) ? { at: next, until: null, words: line, line } : null);
    const takes: string | undefined = then?.words.match(/\bover\s+(?:the\s+next\s+)?(\d{1,3})\s*s/i)?.[1];
    next = then && takes ? then.at + Number(takes) : null;
    if (then) stamped.push(then);
    else rest.push(line);
  }

  const end = stamped.at(-1);
  if (end && DONE.test(end.words) && !BY_HAND.test(end.words) && !OPEN.test(end.words) && end.words.search(AMOUNT) < 0) {
    stamped.pop();
    return { stamped, rest, over: [end.at, end.until ?? end.at] };
  }
  return { stamped, rest, over: null };
}

// water: all of it, when the recipe says so. fits: whether that much would suit
// the dose. Empty when the times or the pours make no sense together.
export function stepsOf(found: Stamped[], water: number | null, fits: (g: number) => boolean, closes: boolean, { conv }: Rules): FoundStep[] {
  const stamped = [...found].sort((a, b) => a.at - b.at);
  if (!stamped.length || stamped[0].at > conv.plausible.first_step_by_s) return [];
  const steps = stamped.map(({ at, words }) => {
    const [open, closed] = [words.search(OPEN), words.search(CLOSED)];
    return { at_s: at, ...read(words.replace(ASIDE, ''), at === stamped[0].at), valve: open < 0 && closed < 0 ? null : open > closed ? ('open' as const) : ('closed' as const), drains: DRAINS.test(words) };
  });
  const amounts = steps.flatMap((s) => s.amount ?? []);
  const scale = amounts.length ? onScale(amounts, water, fits, conv.rounding.water_g) : [];
  if (!scale) return [];
  // A brewer with a valve that says nothing about it lets go when it drains.
  if ((closes || steps.some((s) => s.valve === 'closed')) && !steps.some((s) => s.valve === 'open')) {
    const last = steps.findLast((s) => s.drains && !s.amount);
    if (last) last.valve = 'open';
  }
  let n = 0;
  const out: FoundStep[] = [];
  for (const { at_s, say, amount, valve } of steps) {
    const to_g = amount ? scale[n++] : null;
    const same = out.at(-1)?.at_s === at_s ? out.at(-1)! : null;
    if (same) Object.assign(same, { to_g: to_g ?? same.to_g, valve: valve ?? same.valve, say: cut(`${same.say}, then ${say.charAt(0).toLowerCase()}${say.slice(1)}`) });
    else out.push({ at_s, to_g, say, valve });
  }
  return out;
}
