// What the shot log teaches (SPEC 6.5). Nothing here is saved: it is all worked
// out from the shots, the events and the confirmed anchors every time. That is
// why a re-anchor can start the learning again without deleting a single shot,
// and why editing an old shot corrects everything that followed from it.
import {
  bagShift,
  defaultRules,
  features,
  fitAging,
  fitSensitivity,
  pauseUnrepeatable,
  predictedSetting,
  prepareBean,
  pyRound,
  recommend,
  replayFeedback,
  tasteWeight,
  timeFromLeverUp,
  timeWindow,
  type AgingSlope,
  type BagShift,
  type FeedbackBag,
  type FeedMethod,
  type Learned,
  type PreparedBean,
  type Recommendation,
  type Rules,
  type Suggestion,
} from '../engine';
import { dayOf, shortDate } from '../lib/dates';
import { basketRating, beanInput, userProfile } from '../storage/bags';
import type { Anchor, AppEvent, Bag, Bean, SavedAnchorContext, Settings, Shot } from '../storage/types';
import { buildFilterLog, learnFilterFor, normalised, type FilterLearning, type FilterLog } from './filterLearning';
import { byTime, eraOf, ms, type LogData } from './log';
import { bagTitle, ROAST } from './words';

const usesScreen = (s: Shot) => s.puck_prep.includes('puck_screen');

// What each name in guardrails.no_learning_after_change_of means in the log.
// Some show in the shots themselves; the others K reports in Settings.
const event = (field: string) => (_a: Shot, _b: Shot, between: AppEvent[]) => between.some((e) => e.type === 'gear_changed' && e.detail?.field === field);
const known = <T>(a: T | undefined, b: T | undefined) => a !== undefined && b !== undefined && a !== b;
const CHANGES: Record<string, { name: string; happened: (before: Shot, after: Shot, between: AppEvent[]) => boolean }> = {
  water_profile: { name: 'water', happened: event('water_profile') },
  basket_id: { name: 'basket', happened: (a, b, between) => known(a.basket_id, b.basket_id) || event('basket_id')(a, b, between) },
  burrs: { name: 'burrs', happened: event('burrs') },
  feed_method: { name: 'feeding method', happened: (a, b) => a.feed_method !== b.feed_method },
  rpm: { name: 'grinder RPM', happened: (a, b) => known(a.grind_rpm, b.grind_rpm) },
  flow_control: { name: 'flow control', happened: (a, b) => a.flow_control !== b.flow_control },
  puck_screen: { name: 'puck screen', happened: (a, b) => usesScreen(a) !== usesScreen(b) },
};

export interface ShotWeight {
  time: number; // for the grinder's sensitivity
  taste: number; // for everything that rests on "balanced"
  why: string | null; // why it doesn't count in full
}

// How much each shot teaches, from the guardrails in espresso_rules.json.
export function shotWeights(shots: Shot[], events: AppEvent[], rules: Rules = defaultRules): Map<string, ShotWeight> {
  const g = rules.esp.guardrails;
  const ordered = [...shots].sort(byTime);
  const cleaned = events.filter((e) => e.type === 'maintenance');
  const out = new Map<string, ShotWeight>();
  ordered.forEach((shot, i) => {
    const at = ms(shot.timestamp);
    const before = ordered[i - 1];
    if (before) {
      const between = events.filter((e) => ms(e.at) > ms(before.timestamp) && ms(e.at) <= at);
      const changed = g.no_learning_after_change_of.find((name) => {
        if (!CHANGES[name]) throw new Error(`The guardrails name a change "${name}" the app can't spot`);
        return CHANGES[name].happened(before, shot, between);
      });
      if (changed) return void out.set(shot.id, { time: 0, taste: 0, why: `It's the first shot after a change of ${CHANGES[changed].name}, so the app doesn't learn from it.` });
    }
    // How many shots since the last clean, this one included.
    const lastClean = Math.max(...cleaned.map((e) => ms(e.at)).filter((t) => t <= at), -Infinity);
    const since = ordered.slice(0, i + 1).filter((s) => ms(s.timestamp) >= lastClean).length;
    if (lastClean > -Infinity && since <= g.post_maintenance_shots_excluded) {
      return void out.set(shot.id, { time: 0, taste: 0, why: 'You had just cleaned the machine, so the app doesn\'t learn from it.' });
    }
    const first = shot.session_shot_index === 1 ? g.first_shot_of_session_weight : 1;
    const masked = shot.taste?.tasted_in === 'milk' || shot.taste?.tasted_in === 'iced' ? g.milk_or_iced_taste_weight : 1;
    const why = first < 1 ? 'The first shot of a session counts half.' : masked < 1 ? 'A taste through milk or ice counts half.' : null;
    out.set(shot.id, { time: first, taste: Math.min(first, masked), why });
  });
  return out;
}

// Does this event start the learned layer again? (learning.re_anchor_on)
export const isReAnchor = (e: AppEvent, rules: Rules = defaultRules) =>
  e.type === 're_anchor' || (e.type === 'gear_changed' && rules.esp.learning.re_anchor_on.includes(String(e.detail?.field)));

// The shots of one bag that can be compared: one feed method, and nothing in
// between that starts the learning again. Each has the suggestion that followed.
export interface BagLog {
  shots: Shot[]; // oldest first
  suggestions: Suggestion[];
}
const EMPTY: BagLog = { shots: [], suggestions: [] };

// A balanced shot that counts, with what the beans were like that day.
interface DialedShot {
  shot: Shot;
  bag: Bag;
  bean: Bean;
  weight: number;
}

export interface LearningLog {
  data: LogData;
  startedAt: number; // the last re-anchor; learning counts from here
  weights: Map<string, ShotWeight>;
  logs: Map<string, BagLog>;
  dialed: DialedShot[]; // oldest first, only since startedAt
  filter: FilterLog; // the same for brews
}

export function feedbackBag(bean: Bean, settings: Settings): FeedbackBag {
  return {
    roast_class: bean.roast_class_resolved,
    origin: bean.origin_country,
    decaf: bean.decaf,
    basket_rated_g: basketRating(settings),
    chirp_point: settings.chirp_point,
  };
}

const restarts = (events: AppEvent[], rules: Rules) => events.filter((e) => isReAnchor(e, rules)).map((e) => ms(e.at));
const logKey = (bagId: string, feed: FeedMethod, era: number) => `${bagId} ${feed} ${era}`;

export function buildLog(data: LogData, rules: Rules = defaultRules): LearningLog {
  const starts = restarts(data.events, rules);
  const weights = shotWeights(data.shots, data.events, rules);
  const groups = new Map<string, Shot[]>();
  for (const shot of [...data.shots].sort(byTime)) {
    const key = logKey(shot.bag_id, shot.feed_method, eraOf(ms(shot.timestamp), starts));
    groups.set(key, [...(groups.get(key) ?? []), shot]);
  }
  const logs = new Map<string, BagLog>();
  const dialed: DialedShot[] = [];
  for (const [key, shots] of groups) {
    const bag = data.bags.find((b) => b.id === shots[0].bag_id);
    const bean = bag && data.beans.get(bag.bean_id);
    if (!bag || !bean) continue;
    const suggestions = replayFeedback(shots.map((s) => ({ ...s, weight: weights.get(s.id)! })), feedbackBag(bean, data.settings), rules);
    shots.forEach((s, i) => {
      const weight = weights.get(s.id)!;
      if (suggestions[i].prep_fault && weight.time > 0) weights.set(s.id, { ...weight, time: 0, why: 'Its taste or the way it ran points at the puck, so its time doesn\'t teach the app about your grinder.' });
    });
    const weighed = shots.map((s) => ({ ...s, weight: weights.get(s.id)! }));
    logs.set(key, { shots, suggestions });
    const now = eraOf(ms(shots[0].timestamp), starts) === starts.length;
    pauseUnrepeatable(weighed, rules).forEach((s, i) => {
      if (tasteWeight(s) === 0 && weights.get(s.id)!.taste > 0) weights.set(s.id, { time: 0, taste: 0, why: 'Another shot pulled the same way took a very different time, so the app doesn\'t learn from either.' });
      if (now && suggestions[i].balanced && tasteWeight(s) > 0) dialed.push({ shot: shots[i], bag, bean, weight: tasteWeight(s) });
    });
  }
  dialed.sort((a, b) => byTime(a.shot, b.shot));
  return { data, startedAt: Math.max(-Infinity, ...starts), weights, logs, dialed, filter: buildFilterLog(data, rules) };
}

// The log a shot belongs to, also from before a re-anchor.
export const logOf = (log: LearningLog, shot: Shot, rules: Rules = defaultRules): BagLog =>
  log.logs.get(logKey(shot.bag_id, shot.feed_method, eraOf(ms(shot.timestamp), restarts(log.data.events, rules)))) ?? EMPTY;

// The log the next shot of a bag follows.
export const currentLog = (log: LearningLog, bagId: string, rules: Rules = defaultRules): BagLog =>
  log.logs.get(logKey(bagId, log.data.settings.feed_method, restarts(log.data.events, rules).length)) ?? EMPTY;

// What the beans were like when a shot was pulled. The storage temperature is
// the one to age them at.
export function beanAt(shot: Pick<Shot, 'timestamp' | 'frozen'>, bean: Bean, bag: Bag, settings: Settings, storageTempC: number, rules: Rules): PreparedBean {
  const input = beanInput(bean, bag, { ...settings, storage_temp_c: storageTempC }, new Date(shot.timestamp));
  return prepareBean({ ...input, frozen: shot.frozen }, rules);
}

const average = (values: { value: number; weight: number }[]) => values.reduce((sum, v) => sum + v.value * v.weight, 0) / values.reduce((sum, v) => sum + v.weight, 0);
const count = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;

// --- Anchors -----------------------------------------------------------------

// The anchor in use for a feed method: the newest one confirmed from a shot
// pulled since the last re-anchor.
export function activeAnchor(log: LearningLog, feed: FeedMethod): Anchor | null {
  return (
    log.data.anchors
      .filter((a) => a.feed_method === feed && ms(a.shot_at) > log.startedAt)
      .sort((a, b) => ms(a.created_at) - ms(b.created_at))
      .at(-1) ?? null
  );
}

// A balanced straight shot. An anchor stays as long as its shot is one.
export function isBalancedStraight(log: LearningLog, shot: Shot, rules: Rules = defaultRules): boolean {
  const { shots, suggestions } = logOf(log, shot, rules);
  const suggestion = suggestions[shots.findIndex((s) => s.id === shot.id)];
  return Boolean(suggestion?.balanced) && shot.drink_type === 'straight' && (shot.taste?.tasted_in ?? 'straight') === 'straight';
}

// A balanced straight shot the app learns from: not the first after a change,
// and not one that didn't repeat.
const couldAnchor = (log: LearningLog, shot: Shot, rules: Rules) =>
  isBalancedStraight(log, shot, rules) && (log.weights.get(shot.id)?.taste ?? 0) > 0;

// How far from the usual time a shot ran, when that is further than the time
// window can move (learning.window_centre). Such a shot can taste right, but
// other coffees shouldn't start from it.
function farFromUsual(shot: Shot, rules: Rules): { pace: 'faster' | 'slower'; usual: [number, number] } | null {
  const usual = timeWindow(shot.dose_g, shot.yield_g, rules);
  const { max_shift_s } = rules.esp.learning.window_centre;
  const time = timeFromLeverUp(shot, rules);
  if (time < usual[0] - max_shift_s) return { pace: 'faster', usual };
  return time > usual[1] + max_shift_s ? { pace: 'slower', usual } : null;
}

// Can this shot become an anchor?
export const canAnchor = (log: LearningLog, shot: Shot, rules: Rules = defaultRules): boolean => couldAnchor(log, shot, rules) && !farFromUsual(shot, rules);

// Why a shot that could be an anchor isn't offered as one.
export const anchorTooFar = (log: LearningLog, shot: Shot, rules: Rules = defaultRules) => (couldAnchor(log, shot, rules) ? farFromUsual(shot, rules) : null);

// The newest shot that could become the anchor, or null when the anchor in use
// is already as new.
export function anchorCandidate(log: LearningLog, feed: FeedMethod, rules: Rules = defaultRules): Shot | null {
  const newest = log.dialed.findLast(({ shot }) => shot.feed_method === feed && canAnchor(log, shot, rules));
  const anchor = activeAnchor(log, feed);
  return newest && (!anchor || ms(newest.shot.timestamp) > ms(anchor.shot_at)) ? newest.shot : null;
}

// Every field in anchor_context.fields, as they were for that shot.
export function anchorFrom(shot: Shot, data: Pick<LogData, 'beans' | 'bags' | 'settings'>, id: string, now: Date, rules: Rules = defaultRules): Anchor {
  const bag = data.bags.find((b) => b.id === shot.bag_id)!;
  const then = beanAt(shot, data.beans.get(bag.bean_id)!, bag, data.settings, shot.storage_temp_c, rules);
  const context: SavedAnchorContext = {
    roast_class: then.roast_class,
    roast_confidence: then.roast_confidence,
    process: then.process ?? null,
    altitude_band: then.altitude_band,
    decaf: then.decaf ?? false,
    species: then.species,
    frozen: then.frozen ?? false,
    effective_age_days: pyRound(then.effective_age_days, 1),
    feed_method: shot.feed_method,
    rpm: shot.grind_rpm ?? null,
    basket_id: shot.basket_id ?? null,
    dose_g: shot.dose_g,
    preset: shot.tca_preset,
    flush_level: shot.flush_level,
    flow_control: shot.flow_control,
    puck_screen: usesScreen(shot),
  };
  return { id, created_at: now.toISOString(), shot_id: shot.id, shot_at: shot.timestamp, bag_id: shot.bag_id, feed_method: shot.feed_method, setting: shot.grind_setting, context };
}

// --- One bag -----------------------------------------------------------------

// The names in learning.similar_coffee, as code. An unknown one stops the app
// rather than being skipped.
interface Kind {
  bean: Bean;
  prepared: PreparedBean;
  latest: number;
}
const otherSpecies = (b: PreparedBean, rules: Rules) => {
  const others = rules.esp.modifiers.flatMap((m) => m.when.species_includes ?? []);
  return b.species.some((s) => others.includes(s));
};
const MUST_MATCH: Record<string, (a: Kind, b: Kind, rules: Rules) => boolean> = {
  roast_class: (a, b) => a.prepared.roast_class === b.prepared.roast_class,
  process: (a, b) => a.prepared.process === b.prepared.process,
  decaf: (a, b) => Boolean(a.prepared.decaf) === Boolean(b.prepared.decaf),
  frozen: (a, b) => Boolean(a.prepared.frozen) === Boolean(b.prepared.frozen),
  species_group: (a, b, rules) => otherSpecies(a.prepared, rules) === otherSpecies(b.prepared, rules),
};
const RANK_BY: Record<string, (a: Kind, past: Kind) => number> = {
  same_coffee: (a, past) => Number(a.bean.id === past.bean.id),
  same_roaster: (a, past) => Number(a.bean.roaster_id !== null && a.bean.roaster_id === past.bean.roaster_id),
  same_altitude_band: (a, past) => Number(a.prepared.altitude_band !== null && a.prepared.altitude_band === past.prepared.altitude_band),
  most_recent: (_a, past) => past.latest,
};
function named<T>(table: Record<string, T>, name: string): T {
  if (!table[name]) throw new Error(`learning.similar_coffee names "${name}", which the app doesn't know`);
  return table[name];
}

export interface BagLearning {
  anchor: Anchor | null;
  learned: Learned;
  log: BagLog; // what the next shot follows
  shift: (BagShift & { days: number }) | null; // how the beans changed since the last shot
  similarBag: Bag | null; // the bag this one starts from, when it has no balanced shot yet
}

export function learnFor(log: LearningLog, bag: Bag, bean: Bean, now: Date, rules: Rules = defaultRules): BagLearning {
  const { data } = log;
  const { settings } = data;
  const { esp, gear } = rules;
  const step = gear.grinder.dial.step_unit;
  const current = currentLog(log, bag.id, rules);
  const anchor = activeAnchor(log, settings.feed_method);
  const input = beanInput(bean, bag, settings, now);
  const today = prepareBean(input, rules);
  // Within this bag, every day is aged at today's storage setting, so a changed
  // setting can't make the beans younger.
  const then = (shot: Shot) => beanAt(shot, bean, bag, settings, settings.storage_temp_c, rules);
  const learned: Learned = {};

  const own = log.dialed.filter((d) => d.bag.id === bag.id && d.shot.feed_method === settings.feed_method);
  const slope: AgingSlope | null = fitAging(
    own.filter((d) => d.shot.frozen === Boolean(today.frozen)).map(({ shot, weight }) => {
      const b = then(shot);
      return { room_days: b.days_room ?? 0, effective_age_days: b.effective_age_days, setting: shot.grind_setting, weight };
    }),
    rules,
  );
  if (slope) learned.aging = { steps_per_day: slope.steps_per_day, from: `from ${count(slope.shots, 'balanced shot')} of this bag` };

  let similarBag: Bag | null = null;
  if (own.length > 0) {
    // Each balanced setting, moved to today's age, against today's prediction.
    const setting = average(own.map(({ shot, weight }) => {
      const s = bagShift(then(shot), today, slope, rules);
      return { value: shot.grind_setting + step * (s.aging_steps + s.state_steps), weight };
    }));
    learned.grind_offset = { source: 'dialed_offset', steps: (setting - predictedSetting(today, anchor, rules)) / step, from: `from ${count(own.length, 'balanced shot')} of this bag` };
  } else {
    const past = new Map<string, { bag: Bag; kind: Kind; offsets: { value: number; weight: number }[] }>();
    for (const { shot, bag: b, bean: coffee, weight } of log.dialed) {
      if (b.id === bag.id || shot.feed_method !== settings.feed_method) continue;
      const prepared = beanAt(shot, coffee, b, settings, shot.storage_temp_c, rules);
      const key = `${b.id} ${shot.frozen}`; // a bag can have shots from frozen and shots from room temperature
      const entry = past.get(key) ?? { bag: b, kind: { bean: coffee, prepared, latest: 0 }, offsets: [] };
      entry.kind = { ...entry.kind, latest: ms(shot.timestamp) };
      entry.offsets.push({ value: (shot.grind_setting - predictedSetting(prepared, anchor, rules)) / step, weight });
      past.set(key, entry);
    }
    const { must_match, rank_by } = esp.learning.similar_coffee;
    const mine: Kind = { bean, prepared: today, latest: 0 };
    const [closest] = [...past.values()]
      .filter((p) => must_match.every((name) => named(MUST_MATCH, name)(mine, p.kind, rules)))
      .sort((a, b) => {
        for (const name of rank_by) {
          const rank = named(RANK_BY, name);
          const difference = rank(mine, b.kind) - rank(mine, a.kind);
          if (difference !== 0) return difference;
        }
        return 0;
      });
    if (closest) {
      similarBag = closest.bag;
      learned.grind_offset = {
        source: 'similar_coffee',
        steps: average(closest.offsets),
        from: `from ${count(closest.offsets.length, 'balanced shot')} of ${bagTitle(closest.kind.bean, data.roasters)}, roasted ${shortDate(closest.bag.roast_date)}`,
      };
    }
  }

  // The bag's own shots already steer its ratio, so only other bags count here.
  const wanted = esp.learning.preferred_ratio;
  const { ratio_range: [low, high] } = esp.roast_baselines[bean.roast_class_resolved];
  const liked = log.dialed
    .filter((d) => d.bag.id !== bag.id && d.bean.roast_class_resolved === bean.roast_class_resolved && d.shot.drink_type === wanted.drink_type)
    .slice(-wanted.last_shots);
  if (liked.length >= wanted.min_shots) {
    const ratio = average(liked.map(({ shot, bag: b, bean: coffee, weight }) => {
      // Take out what the process, decaf and so on added to that bag's ratio.
      const prepared = beanAt(shot, coffee, b, settings, shot.storage_temp_c, rules);
      const added = features(prepared, rules).ratio - esp.roast_baselines[prepared.roast_class].ratio;
      return { value: shot.yield_g / shot.dose_g - added, weight };
    }));
    learned.ratio = { value: Math.min(high, Math.max(low, ratio)), from: `from ${count(liked.length, 'balanced shot')} of other ${ROAST[bean.roast_class_resolved].toLowerCase()} roasts` };
  }

  const last = current.shots.at(-1);
  const seconds = current.suggestions.at(-1)?.window_shift_s ?? 0;
  if (seconds !== 0) learned.window_shift = { seconds, from: `from ${count(own.length, 'balanced shot')} of this bag` };
  if (last) {
    const weighed = current.shots.map((s) => ({ ...s, weight: log.weights.get(s.id)! }));
    const fit = fitSensitivity(weighed, last.grind_rpm ?? null, rules);
    if (fit.pairs > 0) learned.sensitivity = { b: fit.b, from: `from ${count(fit.pairs, 'pair')} of shots of this bag` };
  }

  const lastBean = last && then(last);
  return {
    anchor,
    learned,
    log: current,
    shift: lastBean ? { ...bagShift(lastBean, today, slope, rules), days: Math.max(0, (today.days_room ?? 0) - (lastBean.days_room ?? 0)) } : null,
    similarBag,
  };
}

// Today's recipes for a bag, with everything learned so far.
export function recipeFor(log: LearningLog, bag: Bag, bean: Bean, now: Date, rules: Rules = defaultRules): { rec: Recommendation; learning: BagLearning; filter: FilterLearning } {
  const learning = learnFor(log, bag, bean, now, rules);
  const { settings } = log.data;
  const filter = learnFilterFor(log.filter, bag);
  const { again } = filter;
  const profile = userProfile(settings, learning.anchor, learning.learned, {
    filter_anchor: filter.anchor && normalised(filter.anchor, rules),
    filter_prior: filter.otherPaper && normalised(filter.otherPaper, rules),
    filter_again: again && { plan: again.plan, from: `from your balanced brew of ${dayOf(again.brew.timestamp)}` },
  });
  return { rec: recommend(beanInput(bean, bag, settings, now), profile, now, rules), learning, filter };
}
