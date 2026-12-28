// How fresh a coffee is, from its roast date and the rules for its roast. It is a
// guide for K, not part of a recipe: that has its own rule for older beans.
import { defaultRules, type Rules } from '../engine';
import { daysBetween, localDate } from '../lib/dates';
import { frozenDays, isFrozen } from '../storage/bags';
import type { Bag, Bean } from '../storage/types';
import { dayCount, ROAST } from './words';

export interface Freshness {
  day: number; // since the roast, without the freezer
  ready: number; // the first day it has rested enough
  best: [first: number, last: number];
  state: 'resting' | 'ready' | 'best' | 'past';
  frozen: boolean;
  words: string; // for a card
  why: string; // for the coffee's own page
}

export function freshness(bean: Pick<Bean, 'roast_class_resolved'>, bag: Pick<Bag, 'roast_date' | 'freezer'>, now: Date, rules: Rules = defaultRules): Freshness {
  const today = localDate(now);
  const day = Math.max(0, daysBetween(bag.roast_date, today) - frozenDays(bag, today));
  const ready = rules.esp.min_rest_days[bean.roast_class_resolved];
  const [first, last] = rules.esp.peak_days[bean.roast_class_resolved];
  const frozen = isFrozen(bag);
  const state = day < ready ? 'resting' : day < first ? 'ready' : day <= last ? 'best' : 'past';

  const more = dayCount(ready - day).replace('\u00a0', '\u00a0more\u00a0');
  const left = last - day + 1; // today is one of them
  const words = { resting: `Let it rest ${more}`, ready: `Best in ${dayCount(first - day)}`, best: `At its best, ${left > 1 ? `${dayCount(left)} left` : 'last\u00a0day'}`, past: 'Past its peak' };
  const usual = `Most ${ROAST[bean.roast_class_resolved].toLowerCase()} roasts taste best as espresso from day ${first} to ${last}.`;
  const why = {
    resting: `Fresh beans still hold gas from roasting, and espresso runs unevenly. This roast needs at least ${dayCount(ready)}. Filter can start sooner.`,
    ready: `Good to use now. ${usual}`,
    best: usual,
    past: `${usual} Still good to drink: it flows faster as it ages, so expect to grind a little finer.`,
  };
  return {
    day, ready, best: [first, last], state, frozen,
    words: frozen ? `Frozen on day\u00a0${day}` : words[state],
    why: frozen ? 'The freezer stops the clock. It goes on when you take the beans out.' : why[state],
  };
}

// Where everything is on a line of all its days, from 0 to 1. A coffee past its peak
// moves on along the rest of it, and then stays at the end.
const AFTER = 0.2; // the share of the line after the best days
export function track({ day, ready, best: [first, last] }: Freshness) {
  const days = last / (1 - AFTER);
  return { ready: ready / days, first: first / days, last: last / days, now: Math.min(1, day / days) };
}

// How it tastes over those days, from 0 to 1: a sketch of the words above, so it has
// no scale. at: how high it is at a place on the line.
const [FRESH, OLD] = [0.3, 0.55]; // on the day of the roast, and at the end of the line
const POINTS = 48;
export function curve({ first, last }: Pick<ReturnType<typeof track>, 'first' | 'last'>) {
  const smooth = (n: number) => n * n * (3 - 2 * n); // leaves and arrives level
  const at = (x: number) => (x < first ? FRESH + (1 - FRESH) * smooth(x / first) : x <= last ? 1 : 1 - (1 - OLD) * smooth((x - last) / (1 - last) / 2) * 2);
  return { at, points: Array.from({ length: POINTS + 1 }, (_, i): [number, number] => [i / POINTS, at(i / POINTS)]) };
}
