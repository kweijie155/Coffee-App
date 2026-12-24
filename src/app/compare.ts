// Finer, coarser or the same: how a card's grind compares with what came before.
import { features, filterGrindSteps, type Learned, type PreparedBean, type Process, type Recommendation, type Rules } from '../engine';
import { isFrozen } from '../storage/bags';
import type { Bag, Bean, Brew, Shot } from '../storage/types';
import { grindChange } from './grind';
import { beanAt, sourceOf, type LearningLog } from './learning';
import { byTime, ms, newestFirst, type LogEntry } from './log';
import { recipeInUse } from './recipes';
import { PROCESS, ROAST } from './words';

// The last thing K ground, for any bag. There is one grinder for espresso and
// filter, so this is where its dial stands now. Taking the burrs out moves the
// dial's zero, so nothing from before that says where it is.
export function lastGround({ data, filter }: LearningLog): LogEntry | null {
  const newest = newestFirst(data.shots, data.brews)[0];
  return newest && ms(newest.timestamp) > (filter.starts.at(-1) ?? -Infinity) ? newest : null;
}

// How to turn it from there. before: the shot or brew that the card's headline
// compares with. When K ground something else since, "go finer" could stand under
// a headline that says "coarser", so then it only says where the dial is.
export function turnAdvice(stands: LogEntry | null, before: LogEntry | undefined, to: number): string | null {
  if (!stands) return null;
  const from = stands.grind_setting;
  if (stands.id === before?.id) return from === to ? 'Keep it as it is' : `Go ${to < from ? 'finer' : 'coarser'}, from ${from.toFixed(2)}`;
  if (from === to) return `Already at ${from.toFixed(2)}`;
  const isShot = 'yield_g' in stands;
  const sameKind = before && isShot === 'yield_g' in before;
  return `Now at ${from.toFixed(2)} (${sameKind ? 'other bag' : isShot ? 'espresso' : 'filter'})`;
}

const BANDS = ['low', 'medium', 'high'];
const ROASTS = Object.keys(ROAST);
const processName = (b: PreparedBean) => PROCESS[(b.process ?? 'washed') as Process];
const others = (b: PreparedBean) => b.species.filter((s) => s !== 'arabica');

// What the grind rules look at, and how to say it. Each fits on one line of the
// card, so the numbers under it stay in view. last: "last espresso".
const REASONS: { parts: (keyof PreparedBean)[]; say: (now: PreparedBean, then: PreparedBean, last: string) => string }[] = [
  { parts: ['roast_class'], say: (now, then, last) => `Roasted ${ROASTS.indexOf(now.roast_class) < ROASTS.indexOf(then.roast_class) ? 'lighter' : 'darker'} than your ${last}.` },
  { parts: ['process'], say: (now, then, last) => `${processName(now)}. Your ${last} was ${processName(then).toLowerCase()}.` },
  // A printed roast level makes the altitude count for less.
  { parts: ['altitude_band', 'roast_confidence'], say: (now, then, last) => `Grown ${BANDS.indexOf(now.altitude_band ?? 'medium') > BANDS.indexOf(then.altitude_band ?? 'medium') ? 'higher up' : 'lower down'} than your ${last}.` },
  { parts: ['effective_age_days'], say: (now, then, last) => `${now.effective_age_days > then.effective_age_days ? 'Older' : 'Fresher'} beans than for your ${last}.` },
  { parts: ['frozen'], say: (now) => (now.frozen ? 'These beans are frozen, the last weren\'t.' : 'The last beans were frozen, these aren\'t.') },
  { parts: ['species'], say: (now, then) => (others(now).length ? `It has ${others(now).join(' and ')} in it, unlike the last.` : `No ${others(then).join(' or ')} in it, unlike the last.`) },
];

export interface Compared {
  title: string;
  why: string;
}

// For the first shot or brew of a bag: finer or coarser than the last coffee K
// made the same way, and the largest reason for it.
export function comparedWithLast(log: LearningLog, kind: 'espresso' | 'filter', rec: Recommendation, learned: Learned, bag: Bag, bean: Bean, now: Date, rules: Rules = log.rules): Compared | null {
  const { data } = log;
  const since = kind === 'espresso' ? log.startedAt : (log.filter.starts.at(-1) ?? -Infinity);
  const entries: (Shot | Brew)[] = kind === 'espresso' ? data.shots : data.brews;
  const last = [...entries].sort(byTime).at(-1);
  const lastBag = last && data.bags.find((b) => b.id === last.bag_id);
  const lastBean = lastBag && data.beans.get(lastBag.bean_id);
  if (!lastBean || ms(last.timestamp) <= since) return null;

  const what = kind === 'espresso' ? 'last espresso' : 'last brew';
  const grind = rec[kind].grind_setting;
  const change = grindChange(last.grind_setting, grind, rules);
  if (!change) return { title: 'Start at the same grind', why: `As your ${what}.` };

  const step = rules.gear.grinder.dial.step_unit;
  const wanted = (grind - last.grind_setting) / step;
  const steps = (b: PreparedBean) => (kind === 'espresso' ? features(b, rules).grind : filterGrindSteps(b, rec.filter.recipe_id, rules));
  const then = beanAt(last, lastBean, lastBag, data.settings, last.storage_temp_c, rules);
  const today = beanAt({ timestamp: now.toISOString(), frozen: isFrozen(bag) }, bean, bag, data.settings, data.settings.storage_temp_c, rules);
  // How far the grind would move if only this one thing were different.
  const parts = REASONS.map(({ parts, say }) => ({ moved: steps({ ...then, ...Object.fromEntries(parts.map((p) => [p, today[p]])) }) - steps(then), why: say(today, then, what) }));
  const added = (b: Bean, recipeId: string | undefined) => sourceOf(b, recipeId, rules)?.grind_steps ?? 0;
  parts.push({
    moved: kind === 'espresso' ? added(bean, recipeInUse(bean, kind)?.id) - added(lastBean, last.recipe_id) : steps(then) - filterGrindSteps(then, last.recipe_id!, rules),
    why: `Another recipe than your ${what}'s.`,
  });
  if (kind === 'espresso') parts.push({ moved: learned.grind_offset?.steps ?? 0, why: learned.grind_offset?.source === 'dialed_offset' ? 'Starts from your other shots of this bag.' : 'Starts from a similar coffee you dialed in.' });
  // And what none of these explains.
  const rest = wanted - parts.reduce((sum, p) => sum + p.moved, 0);
  parts.push({
    moved: rest,
    why: rec[kind].uncalibrated ? 'Your grinder isn\'t calibrated yet.' : `The last one was ${rest > 0 ? 'finer' : 'coarser'} than its recipe.`,
  });
  const [largest] = parts.sort((a, b) => b.moved * Math.sign(wanted) - a.moved * Math.sign(wanted));
  return { title: `Start ${change}`, why: largest.why };
}
