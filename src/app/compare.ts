// Finer, coarser or the same: how a card's grind compares with what came before.
import { defaultRules, features, filterGrindSteps, type Learned, type PreparedBean, type Process, type Recommendation, type Rules } from '../engine';
import { isFrozen } from '../storage/bags';
import type { Bag, Bean, Brew, Shot } from '../storage/types';
import { grindChange } from './grind';
import { beanAt, type LearningLog } from './learning';
import { byTime, ms, newestFirst, type LogEntry } from './log';
import { PROCESS_SHORT, ROAST } from './words';

// The last thing K ground, for any bag. There is one grinder for espresso and
// filter, so this is where its dial stands now. Taking the burrs out moves the
// dial's zero, so nothing from before that says where it is.
export function lastGround({ data, filter }: LearningLog): LogEntry | null {
  const newest = newestFirst(data.shots, data.brews)[0];
  return newest && ms(newest.timestamp) > (filter.starts.at(-1) ?? -Infinity) ? newest : null;
}

// How to turn it from there.
export function turnAdvice(from: number | null, to: number, rules: Rules = defaultRules): string | null {
  if (from === null) return null;
  const change = grindChange(from, to, rules);
  return change ? `turn it ${to < from ? 'finer' : 'coarser'}, from ${from.toFixed(2)}` : 'keep it as it is';
}

const BANDS = ['low', 'medium', 'high'];
const ROASTS = Object.keys(ROAST);
const processName = (b: PreparedBean) => PROCESS_SHORT[(b.process ?? 'washed') as Process].toLowerCase();
const others = (b: PreparedBean) => b.species.filter((s) => s !== 'arabica');

// What the grind rules look at, and how to say it.
const REASONS: { parts: (keyof PreparedBean)[]; say: (now: PreparedBean, then: PreparedBean) => string }[] = [
  { parts: ['roast_class'], say: (now, then) => `this coffee is roasted ${ROASTS.indexOf(now.roast_class) < ROASTS.indexOf(then.roast_class) ? 'lighter' : 'darker'}` },
  { parts: ['process'], say: (now, then) => `this coffee is ${processName(now)}, not ${processName(then)}` },
  // A printed roast level makes the altitude count for less.
  { parts: ['altitude_band', 'roast_confidence'], say: (now, then) => `this coffee grew ${BANDS.indexOf(now.altitude_band ?? 'medium') > BANDS.indexOf(then.altitude_band ?? 'medium') ? 'higher up' : 'lower down'}` },
  { parts: ['effective_age_days'], say: (now, then) => `these beans are ${now.effective_age_days > then.effective_age_days ? 'older' : 'fresher'}` },
  { parts: ['frozen'], say: (now) => (now.frozen ? 'these beans are frozen' : 'these beans aren\'t frozen') },
  { parts: ['species'], say: (now, then) => (others(now).length ? `this coffee has ${others(now).join(' and ')} in it` : `this coffee has no ${others(then).join(' or ')} in it`) },
];

export interface Compared {
  title: string;
  why: string;
}

// For the first shot or brew of a bag: finer or coarser than the last coffee K
// made the same way, and the largest reason for it.
export function comparedWithLast(log: LearningLog, kind: 'espresso' | 'filter', rec: Recommendation, learned: Learned, bag: Bag, bean: Bean, now: Date, rules: Rules = defaultRules): Compared | null {
  const { data } = log;
  const since = kind === 'espresso' ? log.startedAt : (log.filter.starts.at(-1) ?? -Infinity);
  const entries: (Shot | Brew)[] = kind === 'espresso' ? data.shots : data.brews;
  const last = [...entries].sort(byTime).at(-1);
  const lastBag = last && data.bags.find((b) => b.id === last.bag_id);
  const lastBean = lastBag && data.beans.get(lastBag.bean_id);
  if (!lastBean || ms(last.timestamp) <= since) return null;

  const what = kind === 'espresso' ? 'shot' : 'brew';
  const grind = rec[kind].grind_setting;
  const change = grindChange(last.grind_setting, grind, rules);
  if (!change) return { title: 'Start at the same grind', why: `As your last ${what}.` };

  const step = rules.gear.grinder.dial.step_unit;
  const wanted = (grind - last.grind_setting) / step;
  const steps = (b: PreparedBean) => (kind === 'espresso' ? features(b, rules).grind : filterGrindSteps(b, rec.filter.recipe_id, rules));
  const then = beanAt(last, lastBean, lastBag, data.settings, last.storage_temp_c, rules);
  const today = beanAt({ timestamp: now.toISOString(), frozen: isFrozen(bag) }, bean, bag, data.settings, data.settings.storage_temp_c, rules);
  // How far the grind would move if only this one thing were different.
  const parts = REASONS.map(({ parts, say }) => ({ moved: steps({ ...then, ...Object.fromEntries(parts.map((p) => [p, today[p]])) }) - steps(then), why: say(today, then) }));
  if (kind === 'espresso') parts.push({ moved: learned.grind_offset?.steps ?? 0, why: 'it starts from a coffee like this that you dialed in' });
  // And what neither explains.
  const rest = wanted - parts.reduce((sum, p) => sum + p.moved, 0);
  parts.push({
    moved: rest,
    why: rec[kind].uncalibrated ? 'your grinder isn\'t calibrated yet' : `that one was ${rest > 0 ? 'finer' : 'coarser'} than its recipe`,
  });
  const [largest] = parts.sort((a, b) => b.moved * Math.sign(wanted) - a.moved * Math.sign(wanted));
  return { title: `Start ${change}`, why: `Than your last ${what}, because ${largest.why}.` };
}
