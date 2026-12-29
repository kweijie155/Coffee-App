// How much coffee is left, how long it lasts at K's pace, and by when the next bag has
// to be roasted so that it has rested in time. The numbers are only as good as the log,
// so K can weigh a bag, and the app counts on from there.
import { defaultRules, type RoastClass, type Rules } from '../engine';
import { addDays, daysBetween, localDate } from '../lib/dates';
import type { Bag, Bean } from '../storage/types';
import { freshness } from './freshness';
import { ms, type LogData, type LogEntry } from './log';

export interface Left {
  g: number;
  share: number; // of the full bag, from 0 to 1
  cups: number | null; // at K's usual dose. null while the app doesn't know it
}
export interface Supply extends Left {
  until: string | null; // the last day with coffee from this bag. null: too few cups to go by, or frozen
  roast_by: string | null; // the last roast date for the next bag of it, to have rested by then
  late: number; // cups that come after its best days
}

const grams = (entries: LogEntry[]) => entries.reduce((sum, e) => sum + e.dose_g, 0);
const dayOf = (e: LogEntry) => localDate(new Date(e.timestamp));

// Grams a day, from what K used lately.
function pace(entries: LogEntry[], today: string, rules: Rules): number | null {
  const { pace_days, min_days_used } = rules.esp.supply;
  const recent = entries.filter((e) => daysBetween(dayOf(e), today) < pace_days);
  if (new Set(recent.map(dayOf)).size < min_days_used) return null;
  const first = entries.map(dayOf).sort()[0];
  return grams(recent) / Math.min(pace_days, daysBetween(first, today) + 1);
}

function gramsLeft(bag: Bag, mine: LogEntry[]): { g: number; full: number } | null {
  const { weighed } = bag;
  const full = bag.net_weight_g ?? weighed?.g;
  if (full === undefined) return null;
  const since = weighed ? mine.filter((e) => ms(e.timestamp) > ms(weighed.at)) : mine;
  return { g: Math.max(0, (weighed?.g ?? full) - grams(since)), full };
}

// entries: everything K pulled and brewed, from any bag.
export function supplyOf(bag: Bag, bean: Pick<Bean, 'roast_class_resolved'>, entries: LogEntry[], now: Date, rules: Rules = defaultRules): Supply | null {
  const today = localDate(now);
  const mine = entries.filter((e) => e.bag_id === bag.id);
  const left = bag.status === 'finished' ? null : gramsLeft(bag, mine);
  if (!left) return null;
  const { g, full } = left;
  const lately = entries.filter((e) => daysBetween(dayOf(e), today) < rules.esp.supply.pace_days);
  const usual = mine.length ? mine : lately;
  const dose = usual.length ? grams(usual) / usual.length : null;
  const known = { g, share: Math.min(1, g / full), cups: dose && Math.floor(g / dose) };

  const perDay = bag.status === 'active' && g > 0 ? pace(mine, today, rules) : null;
  if (!perDay || !dose) return { ...known, until: null, roast_by: null, late: 0 };
  const until = addDays(today, Math.floor(g / perDay));
  const { day, best: [, last] } = freshness(bean, bag, now, rules);
  const after = g - perDay * (last - day + 1); // today is one of the best days, too
  return { ...known, until, roast_by: rested(until, bean.roast_class_resolved, rules), late: day <= last && after > 0 ? Math.floor(after / dose) : 0 };
}

// A roast from this day is ready on the first day without coffee.
const rested = (until: string, roast: RoastClass, rules: Rules) => addDays(until, 1 - rules.esp.min_rest_days[roast]);

export const isLow = ({ cups }: Left, rules: Rules = defaultRules) => cups !== null && cups <= rules.esp.supply.low_cups;

export function leftWords({ g, cups }: Left): string {
  if (g === 0) return 'Should be empty';
  if (cups === null) return `${Math.round(g)}\u00a0g left`;
  return cups === 0 ? 'Less than a cup left' : `About ${cups} ${cups === 1 ? 'cup' : 'cups'} left`;
}

export interface Shelf {
  g: number; // in the open bags
  share: number; // of all of them full
  frozen_g: number;
  days: number;
  until: string;
  roast: RoastClass; // what K drinks most
  rest: number; // the days it rests
  roast_by: string;
  soon: boolean; // that day is here, so it's time to buy
}

// All open bags together. null when a bag has no weight, or there is too little to go by.
export function shelfSupply({ bags, beans, shots, brews }: Pick<LogData, 'bags' | 'beans' | 'shots' | 'brews'>, now: Date, rules: Rules = defaultRules): Shelf | null {
  const today = localDate(now);
  const entries: LogEntry[] = [...shots, ...brews];
  const left = (state: Bag['status']) => bags.filter((b) => b.status === state).map((b) => gramsLeft(b, entries.filter((e) => e.bag_id === b.id)));
  const sum = (some: (ReturnType<typeof gramsLeft>)[], of: 'g' | 'full') => some.reduce((all, one) => all + (one?.[of] ?? 0), 0);
  const open = left('active');
  const perDay = pace(entries, today, rules);
  if (!open.length || open.includes(null) || !perDay) return null;
  const g = sum(open, 'g');

  const used = new Map<RoastClass, number>();
  for (const e of entries) {
    const roast = beans.get(e.bean_id)?.roast_class_resolved;
    if (roast && daysBetween(dayOf(e), today) < rules.esp.supply.pace_days) used.set(roast, (used.get(roast) ?? 0) + e.dose_g);
  }
  const [most] = [...used].sort((a, b) => b[1] - a[1]);
  if (!most) return null;
  const [roast] = most;
  const days = Math.floor(g / perDay);
  const until = addDays(today, days);
  const roast_by = rested(until, roast, rules);
  return { g, share: g / sum(open, 'full'), frozen_g: sum(left('frozen'), 'g'), days, until, roast, rest: rules.esp.min_rest_days[roast], roast_by, soon: daysBetween(roast_by, today) >= 0 };
}
