// What K's log says: short findings, each with how much is behind it, and only when
// there is enough (insights in espresso_rules.json). They are only shown. What the
// engine learns from the same shots is in learning.ts.
import { features, fitSensitivity, onlyGrindChanged, timeAt, timeFromLeverUp, usableTimes, type Rules, type RoastClass } from '../engine';
import type { Shot } from '../storage/types';
import type { Data } from './data';
import { beanAt, isBalancedShot, logOf, shotWeights, type LearningLog } from './learning';
import { byTime } from './log';
import { feel, ROAST } from './words';

export type FindingPicture =
  | { what: 'bags'; bags: number[] } // shots until the first balanced one, the oldest bag first
  | { what: 'days'; last: number; shots: { day: number; feel: string }[] }
  | { what: 'ratio'; roasts: { roast: RoastClass; ratio: number; app: number; shots: number }[] }
  | { what: 'step'; time: number; seconds: number } // the last shot, and how much longer it runs a step finer
  | { what: 'first'; next: number; gap: number }; // the usual time of the next one, and how much longer the first one runs
export interface Finding { id: 'dialing' | 'days' | 'ratio' | 'step' | 'first'; says: string; from: string; picture: FindingPicture }

type Log = Pick<Data, 'shots' | 'events' | 'beans' | 'bags' | 'settings'> & { log: LearningLog };

const middle = (values: number[]) => { // of an even number the higher one, so nothing sounds better than it was
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};
const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;
const halves = (s: number) => Math.round(s * 2) / 2;
const tenth = (r: number) => Math.round(r * 10) / 10;
const several = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;

export function insights(data: Log, now: Date, rules: Rules = data.log.rules): Finding[] {
  const shots = data.shots.filter((s) => Date.parse(s.timestamp) <= now.getTime()).sort(byTime);
  return [dialing(data, shots, rules), days(data, shots, rules), ratio(data, shots, rules), step(data, rules), first(data, shots, rules)].flatMap((f) => f ?? []);
}

// How many shots it takes until a new bag has its first balanced one.
function dialing({ log }: Log, shots: Shot[], { esp }: Rules): Finding | null {
  const bags = [...new Set(shots.map((s) => s.bag_id))].flatMap((id) => {
    const nth = shots.filter((s) => s.bag_id === id).findIndex((s) => isBalancedShot(log, s));
    return nth < 0 ? [] : [nth + 1];
  });
  if (bags.length < esp.insights.min_bags) return null;
  const usual = middle(bags);
  const says = usual === 1
    ? 'With a new bag your first shot is balanced already.'
    : `A new bag takes you ${usual} shots until one is balanced.${bags[0] > usual ? ` The first one took ${bags[0]}.` : ''}`;
  return { id: 'dialing', says, from: `From ${several(bags.length, 'bag')}`, picture: { what: 'bags', bags } };
}

// How old the beans were, without the days in the freezer.
function days({ beans, bags, settings }: Log, shots: Shot[], rules: Rules): Finding | null {
  const aged = shots.flatMap((s) => {
    const bag = bags.find((b) => b.id === s.bag_id);
    const bean = bag && beans.get(bag.bean_id);
    const day = bag && bean && s.taste ? beanAt(s, bean, bag, settings, s.storage_temp_c, rules).days_room : null;
    return day == null ? [] : [{ day: Math.max(0, Math.round(day)), feel: feel(s.taste) }];
  }).sort((a, b) => a.day - b.day);
  const good = aged.filter((s) => s.feel === 'balanced').map((s) => s.day);
  if (good.length < rules.esp.insights.min_shots) return null;
  const [from, to] = [good[0], good.at(-1)!];
  const says = from === to ? `Your balanced espressos all came on day ${from} after roasting.` : `Your balanced espressos came ${from} to ${to} days after roasting, the middle one on day ${middle(good)}.`;
  return { id: 'days', says, from: `From ${several(good.length, 'balanced shot')}`, picture: { what: 'days', last: aged.at(-1)!.day, shots: aged } };
}

// The ratio of K's balanced straight shots at each roast level, beside what the app
// would start those coffees with.
function ratio({ log, beans, bags, settings }: Log, shots: Shot[], rules: Rules): Finding | null {
  const { preferred_ratio: wanted } = rules.esp.learning;
  const liked = shots.flatMap((s) => {
    const bag = bags.find((b) => b.id === s.bag_id);
    const bean = bag && beans.get(bag.bean_id);
    if (!bag || !bean || s.recipe_id !== undefined || s.drink_type !== wanted.drink_type || !isBalancedShot(log, s)) return [];
    return [{ roast: bean.roast_class_resolved, ratio: s.yield_g / s.dose_g, app: features(beanAt(s, bean, bag, settings, s.storage_temp_c, rules), rules).ratio }];
  });
  const roasts = (Object.keys(ROAST) as RoastClass[]).flatMap((roast) => {
    const mine = liked.filter((l) => l.roast === roast).slice(-wanted.last_shots);
    return mine.length < wanted.min_shots ? [] : [{ roast, ratio: tenth(mean(mine.map((l) => l.ratio))), app: tenth(mean(mine.map((l) => l.app))), shots: mine.length }];
  });
  if (!roasts.length) return null;
  const [one] = roasts;
  const says = roasts.length > 1
    ? 'The ratios you like, by roast level, and where the app starts.'
    : `You like ${ROAST[one.roast].toLowerCase()} roasts at about 1:${one.ratio.toFixed(1)}${one.ratio === one.app ? ', where the app starts them.' : `. The app starts them at 1:${one.app.toFixed(1)}.`}`;
  return { id: 'ratio', says, from: `From ${several(roasts.reduce((sum, r) => sum + r.shots, 0), 'balanced shot')}`, picture: { what: 'ratio', roasts } };
}

// What one step on the dial is worth, in seconds at the shot K pulled last.
function step({ log }: Log, rules: Rules): Finding | null {
  let pairs = 0;
  let sum = 0;
  let last: Shot | undefined;
  for (const { shots } of log.logs.values()) {
    const weighed = shots.map((s) => ({ ...s, weight: log.weights.get(s.id)! }));
    for (const rpm of new Set(shots.map((s) => s.grind_rpm ?? null))) {
      const fit = fitSensitivity(weighed, rpm, rules);
      if (!fit.pairs) continue;
      pairs += fit.pairs;
      sum += fit.b * fit.pairs;
      const at = usableTimes(weighed, rpm, rules).at(-1);
      if (at && (!last || byTime(at, last) > 0)) last = at;
    }
  }
  if (!last || pairs < rules.esp.insights.min_pairs) return null;
  const seconds = halves(timeAt(last, last.grind_setting - rules.gear.grinder.dial.step_unit, last.yield_g, sum / pairs, rules) - timeFromLeverUp(last, rules));
  return { id: 'step', says: `One step finer makes a shot run about ${seconds} s longer.`, from: `From ${several(pairs, 'pair')} of shots`, picture: { what: 'step', time: timeFromLeverUp(last, rules), seconds } };
}

// The first shot of a session beside the one right after it, pulled the same way. What
// more in the cup adds to the time is taken out.
function first({ log, events }: Log, shots: Shot[], rules: Rules): Finding | null {
  const { min_sessions, same_time_s } = rules.esp.insights;
  const [low, high] = rules.esp.guardrails.no_sensitivity_update_if_time_s_outside;
  // Not after a change or a clean, and not when the puck was to blame. Two shots that
  // don't repeat stay in here, though learning leaves them out: that is the question.
  const weights = shotWeights(shots, events, rules);
  const counts = (s: Shot) => {
    const { shots: own, suggestions } = logOf(log, s, rules);
    const time = timeFromLeverUp(s, rules);
    return weights.get(s.id)!.time > 0 && !suggestions[own.findIndex((o) => o.id === s.id)]?.prep_fault && time >= low && time <= high;
  };
  const gaps = shots.flatMap((a, i) => {
    const b = shots[i + 1];
    if (!b || a.session_shot_index !== 1 || b.session_shot_index !== 2 || a.bag_id !== b.bag_id || a.grind_setting !== b.grind_setting) return [];
    if (!onlyGrindChanged(a, b, rules) || !counts(a) || !counts(b)) return [];
    const next = timeAt(b, a.grind_setting, a.yield_g, 0, rules);
    return [{ next, gap: timeFromLeverUp(a, rules) - next }];
  });
  if (gaps.length < min_sessions) return null;
  const sorted = gaps.map((g) => g.gap).sort((x, y) => x - y);
  const gap = halves((sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2);
  const runs = Math.abs(gap) < same_time_s ? 'takes as long as' : `runs ${Math.abs(gap)} s ${gap > 0 ? 'slower' : 'faster'} than`;
  return { id: 'first', says: `Your first shot of a session ${runs} the next one with the same settings.`, from: `From ${several(gaps.length, 'session')}`, picture: { what: 'first', next: halves(middle(gaps.map((g) => g.next))), gap } };
}
