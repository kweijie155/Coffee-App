// One month of K's coffee: what src/screens/Month.tsx shows and what its picture says.
// Only counted from the log. Nothing here changes a recipe.
import type { Bean } from '../storage/types';
import { addDays, daysBetween, localDate, MONTHS } from '../lib/dates';
import { isShot } from './collection';
import type { Data } from './data';
import { byTime, type LogEntry } from './log';
import { feel } from './words';

export interface RecapDay {
  date: string;
  cups: number | null; // null: still to come
  bean?: Bean; // the coffee K had most of that day
}
export interface CoffeeCount { bean: Bean; cups: number; balanced: number }
export interface Recap {
  month: string; // '2026-12'
  running: boolean; // it isn't over
  days: RecapDay[];
  cups: number; // tasted, so not a shot that choked
  shots: number;
  brews: number;
  used: number; // days with a cup
  run: { days: number; from: string; to: string } | null; // the longest one without a day off
  grams: number; // ground, for the ones that choked too
  balanced: number;
  ratio: number | null; // the usual one, of the espressos, else of the filters
  hour: number | null; // the one with most cups, from 0 to 23
  coffee: CoffeeCount | null;
  all: CoffeeCount[]; // every coffee, most cups first
  coffees: number;
}

const SAME_HOUR = 3; // cups, before an hour is a habit

const dayOfEntry = (e: LogEntry) => localDate(new Date(e.timestamp));
const count = <T>(list: T[], of: (item: T) => string | number) => {
  const out = new Map<string | number, T[]>();
  for (const item of list) out.set(of(item), [...(out.get(of(item)) ?? []), item]);
  return out;
};
function middle(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const half = sorted.length / 2;
  return Math.round(((sorted[Math.ceil(half) - 1] + sorted[Math.floor(half)]) / 2) * 10) / 10;
}

export function recap({ shots, brews, beans }: Pick<Data, 'shots' | 'brews' | 'beans'>, month: string, now: Date): Recap {
  const today = localDate(now);
  const first = `${month}-01`;
  const made = [...shots, ...brews].filter((e) => dayOfEntry(e).startsWith(month) && dayOfEntry(e) <= today).sort(byTime);
  const cups = made.filter((e) => e.taste !== null);
  const byDay = count(cups, dayOfEntry);
  // Most cups first, then most balanced, then the one K had last.
  const ranked = (list: LogEntry[]): CoffeeCount[] => [...count(list, (e) => e.bean_id)]
    .flatMap(([id, mine]) => {
      const bean = beans.get(String(id));
      return bean ? [{ bean, cups: mine.length, balanced: mine.filter((e) => feel(e.taste) === 'balanced').length, last: mine.at(-1)! }] : [];
    })
    .sort((a, b) => b.cups - a.cups || b.balanced - a.balanced || byTime(b.last, a.last))
    .map(({ bean, cups: n, balanced }) => ({ bean, cups: n, balanced }));

  const days: RecapDay[] = [];
  for (let date = first; date.startsWith(month); date = addDays(date, 1)) {
    const that = byDay.get(date) ?? [];
    days.push(date > today ? { date, cups: null } : { date, cups: that.length, ...(that.length > 0 && { bean: ranked(that)[0]?.bean }) });
  }
  let run: Recap['run'] = null;
  let from: string | null = null;
  for (const { date, cups: n } of days) {
    if (!n) from = null;
    else {
      from ??= date;
      const long = daysBetween(from, date) + 1;
      if (long > 1 && long >= (run?.days ?? 0)) run = { days: long, from, to: date };
    }
  }
  const espresso = cups.filter(isShot);
  const filters = cups.flatMap((e) => (isShot(e) ? [] : [e]));
  const [hour, inIt] = [...count(cups, (e) => new Date(e.timestamp).getHours())].sort(([a, x], [b, y]) => y.length - x.length || Number(a) - Number(b))[0] ?? [null, []];
  const all = ranked(cups);
  return {
    month, running: today.startsWith(month), days,
    cups: cups.length, shots: espresso.length, brews: filters.length, used: byDay.size, run,
    grams: made.reduce((sum, e) => sum + e.dose_g, 0),
    balanced: cups.filter((e) => feel(e.taste) === 'balanced').length,
    ratio: middle(espresso.length ? espresso.map((e) => e.yield_g / e.dose_g) : filters.map((e) => e.water_g / e.dose_g)),
    hour: inIt.length >= SAME_HOUR ? Number(hour) : null,
    coffee: all[0] ?? null, all, coffees: all.length,
  };
}

// The months with a cup in them, the newest first. The running one is always there.
export const monthsWith = (entries: LogEntry[], now: Date): string[] =>
  [...new Set([localDate(now), ...entries.filter((e) => e.taste !== null).map(dayOfEntry)].filter((d) => d <= localDate(now)).map((d) => d.slice(0, 7)))].sort().reverse();
export function around(months: string[], month: string): { before: string | null; after: string | null } {
  return { before: months.find((m) => m < month) ?? null, after: months.filter((m) => m > month).at(-1) ?? null };
}

export const monthName = (month: string) => MONTHS[Number(month.slice(5)) - 1];
const several = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const weight = (g: number) => (g < 1000 ? `${Math.round(g)} g` : `${(g / 1000).toFixed(1)} kg`);
const oClock = (h: number) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;
export const cupsOn = ({ cups, used }: Pick<Recap, 'cups' | 'used'>) => `${several(cups, 'cup')} on ${several(used, 'day')}`;

// [value, what it is], for the picture. What there is none of is left out.
export function stats(r: Recap): [string, string][] {
  if (!r.cups) return [];
  return [
    [String(r.balanced), 'balanced'],
    ...(r.run ? [[several(r.run.days, 'day'), 'in a row'] as [string, string]] : []),
    [weight(r.grams), 'of coffee'],
    ...(r.ratio === null ? [] : [[`1:${r.ratio.toFixed(1)}`, 'usual ratio'] as [string, string]]),
    ...(r.hour === null ? [] : [[oClock(r.hour), 'coffee time'] as [string, string]]),
    [String(r.coffees), r.coffees === 1 ? 'coffee' : 'coffees'],
  ];
}
export function inWords(r: Recap, coffee: string): string {
  const facts = stats(r).map(([value, what]) => `${value} ${what}.`);
  return [`${monthName(r.month)} ${r.month.slice(0, 4)}${r.running ? ' so far' : ''}: ${cupsOn(r)}.`, ...facts, ...(r.coffee ? [`Coffee of the month: ${coffee}, ${several(r.coffee.cups, 'cup')}.`] : [])].join(' ');
}
