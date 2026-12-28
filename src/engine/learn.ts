// What the shots teach (07, step 5): how much one grind step changes the time,
// how fast a bag drifts as it ages, and which shots are too alike or too odd to
// trust. Pure functions over a list of shots. app/learning.ts decides which
// shots they see.
import { agingGrindDrift } from './bean';
import { features } from './features';
import { pyRound } from './round';
import { defaultRules, type Rules } from './rules';
import type { FlushLevel, PreparedBean } from './types';

// The parts of a shot these functions compare.
export interface TimedShot {
  dose_g: number;
  yield_g: number;
  time_s: number;
  first_drip_s?: number | null;
  timer_source?: 'app' | 'lever_up' | 'first_drip';
  grind_setting: number;
  grind_rpm?: number | null;
  tca_preset: number;
  flush_level: FlushLevel;
  frozen?: boolean;
  timestamp?: string;
  taste: { extraction: number } | null; // null when the shot choked
  // How much this shot counts in learning: 0 when a guardrail leaves it out,
  // and less than 1 for the first shot of a session. 1 when not given.
  weight?: { time: number; taste: number };
}

export const timeWeight = (s: TimedShot) => s.weight?.time ?? 1;
export const tasteWeight = (s: TimedShot) => s.weight?.taste ?? 1;

// Seconds from lever up. A scale that starts at the first drip misses the fill
// (guardrails.timer_source_correction).
export function timeFromLeverUp(shot: TimedShot, rules: Rules = defaultRules): number {
  if (shot.timer_source !== 'first_drip') return shot.time_s;
  return shot.time_s + (shot.first_drip_s ?? rules.esp.sensitivity_model.first_drip_default_s);
}

// ln(flow time), the left side of the sensitivity model. The flow starts at the
// first drip. Number.EPSILON keeps the logarithm finite.
export function logFlow(timeS: number, firstDripS: number | null | undefined, rules: Rules = defaultRules): number {
  return Math.log(Math.max(timeS - (firstDripS ?? rules.esp.sensitivity_model.first_drip_default_s), Number.EPSILON));
}

const steps = (from: TimedShot, to: TimedShot, rules: Rules) =>
  pyRound((to.grind_setting - from.grind_setting) / rules.gear.grinder.dial.step_unit, 6);

// Two shots of a bag pulled the same way, apart from the grind setting.
export function onlyGrindChanged(a: TimedShot, b: TimedShot, rules: Rules = defaultRules): boolean {
  const same = rules.esp.same_inputs;
  // Rounded, so 18.3 - 18 = 0.30000000000000071 still counts as 0.3.
  const within = (x: number, y: number, limit: number) => pyRound(Math.abs(x - y), 6) <= limit;
  const days = () => (a.timestamp && b.timestamp ? Math.abs(Date.parse(a.timestamp) - Date.parse(b.timestamp)) / 86_400_000 : 0);
  return (
    a.taste !== null &&
    b.taste !== null &&
    (a.grind_rpm ?? null) === (b.grind_rpm ?? null) &&
    a.tca_preset === b.tca_preset &&
    a.flush_level === b.flush_level &&
    Boolean(a.frozen) === Boolean(b.frozen) &&
    within(a.dose_g, b.dose_g, same.dose_g) &&
    within(a.yield_g, b.yield_g, same.yield_g) &&
    days() <= same.max_days_apart
  );
}

const sameInputs = (a: TimedShot, b: TimedShot, rules: Rules) => steps(a, b, rules) === 0 && onlyGrindChanged(a, b, rules);

// How far a shot's time is from the nearest shot pulled exactly the same way,
// if that is more than the guardrail allows. Null when it has no twin, or when
// at least one twin agrees with it. Shots that a guardrail leaves out aren't
// compared: something else is known to have changed their time.
export function repeatGap(shots: TimedShot[], i: number, rules: Rules = defaultRules): number | null {
  if (timeWeight(shots[i]) === 0) return null;
  const time = (s: TimedShot) => timeFromLeverUp(s, rules);
  const gaps = shots
    .filter((s, j) => j !== i && timeWeight(s) > 0 && sameInputs(s, shots[i], rules))
    .map((s) => pyRound(Math.abs(time(s) - time(shots[i])), 1));
  if (gaps.length === 0) return null;
  const nearest = Math.min(...gaps);
  return nearest > rules.esp.guardrails.repeatability_max_gap_s ? nearest : null;
}

// The shots of one bag and feed method with the ones that don't repeat left out
// of learning ("pause learning"). A later twin that agrees brings one back.
export function pauseUnrepeatable<T extends TimedShot>(shots: T[], rules: Rules = defaultRules): T[] {
  return shots.map((s, i) => (repeatGap(shots, i, rules) === null ? s : { ...s, weight: { time: 0, taste: 0 } }));
}

export interface Sensitivity {
  b: number; // how much ln(flow time) falls per step coarser
  pairs: number; // how many pairs of shots it was fitted from
}

// The middle value, counting each one by its weight.
function weightedMedian(values: { value: number; weight: number }[]): number {
  const sorted = [...values].sort((a, b) => a.value - b.value);
  const half = sorted.reduce((sum, v) => sum + v.weight, 0) / 2;
  let sum = 0;
  for (let i = 0; i < sorted.length; i++) {
    sum += sorted[i].weight;
    if (Math.abs(sum - half) < 1e-9 && i + 1 < sorted.length) return (sorted[i].value + sorted[i + 1].value) / 2;
    if (sum > half) return sorted[i].value;
  }
  return sorted[sorted.length - 1].value;
}

// The shots whose time says something about the grind. Not one that choked, ran far
// outside the usual, doesn't repeat, or is left out by another guardrail.
export function usableTimes<T extends TimedShot>(shots: T[], rpm: number | null, rules: Rules = defaultRules): T[] {
  const [minTime, maxTime] = rules.esp.guardrails.no_sensitivity_update_if_time_s_outside;
  return pauseUnrepeatable(shots, rules).filter((s) => {
    const time = timeFromLeverUp(s, rules);
    return s.taste !== null && (s.grind_rpm ?? null) === rpm && timeWeight(s) > 0 && time >= minTime && time <= maxTime;
  });
}

// ln(t_flow) = a - b * setting_steps, for shots of one bag, feed method and RPM.
// b is the median slope over pairs where only the grind changed, pulled toward
// the prior while there are few pairs.
export function fitSensitivity(shots: TimedShot[], rpm: number | null, rules: Rules = defaultRules): Sensitivity {
  const model = rules.esp.sensitivity_model;
  const usable = usableTimes(shots, rpm, rules);
  const slopes: { value: number; weight: number }[] = [];
  usable.forEach((a, i) => {
    for (const b of usable.slice(i + 1)) {
      const moved = steps(a, b, rules);
      if (Math.abs(moved) < model.pair_min_steps || !onlyGrindChanged(a, b, rules)) continue;
      const change = logFlow(timeFromLeverUp(b, rules), b.first_drip_s, rules) - logFlow(timeFromLeverUp(a, rules), a.first_drip_s, rules);
      slopes.push({ value: -change / moved, weight: Math.min(timeWeight(a), timeWeight(b)) });
    }
  });
  if (slopes.length === 0) return { b: model.b_prior_per_step, pairs: 0 };
  const n = slopes.reduce((sum, s) => sum + s.weight, 0);
  const trust = n / (n + model.shrink_n);
  const [low, high] = model.b_limits_per_step;
  const fitted = trust * weightedMedian(slopes) + (1 - trust) * model.b_prior_per_step;
  return { b: Math.min(high, Math.max(low, fitted)), pairs: slopes.length };
}

// Steps between a flow time and the one aimed for. Positive means the shot ran
// slow, so coarser.
export const stepsToTarget = (logActual: number, logTarget: number, b: number) => pyRound((logActual - logTarget) / b);

// How long a shot would take at another setting and yield, in seconds from lever up.
// It turns stepsToTarget around: that one says how far to turn the grinder for a time.
// More in the cup adds as many seconds as it does to the time window.
export function timeAt(shot: TimedShot, setting: number, yieldG: number, b: number, rules: Rules = defaultRules): number {
  const { first_drip_default_s } = rules.esp.sensitivity_model;
  const drip = shot.first_drip_s ?? first_drip_default_s;
  const moved = (setting - shot.grind_setting) / rules.gear.grinder.dial.step_unit;
  const flow = (timeFromLeverUp(shot, rules) - drip) * Math.exp(-b * moved);
  return Math.max(drip, drip + flow + (yieldG - shot.yield_g) / rules.esp.time_window_model.late_flow_g_per_s);
}

// A balanced shot, for the aging fit.
export interface AgedShot {
  room_days: number;
  effective_age_days: number;
  setting: number;
  weight: number;
}

export interface AgingSlope {
  steps_per_day: number; // per effective day; negative is finer
  shots: number;
}

// The bag's own drift: a straight line through its balanced settings against
// effective age. Null until there are enough shots over enough days.
export function fitAging(shots: AgedShot[], rules: Rules = defaultRules): AgingSlope | null {
  const model = rules.esp.aging_model;
  const used = shots.filter((s) => s.weight > 0);
  if (used.length < model.learned_min_shots) return null;
  const days = used.map((s) => s.room_days);
  if (Math.max(...days) - Math.min(...days) < model.learned_min_span_days) return null;
  const total = used.reduce((sum, s) => sum + s.weight, 0);
  const mean = (get: (s: AgedShot) => number) => used.reduce((sum, s) => sum + s.weight * get(s), 0) / total;
  const age = mean((s) => s.effective_age_days);
  const setting = mean((s) => s.setting);
  const spread = mean((s) => (s.effective_age_days - age) ** 2);
  if (spread === 0) return null;
  const together = mean((s) => (s.effective_age_days - age) * (s.setting - setting));
  return { steps_per_day: together / spread / rules.gear.grinder.dial.step_unit, shots: used.length };
}

export interface BagShift {
  aging_steps: number;
  state_steps: number; // taken out of the freezer, or put in it
  dose_g: number;
}

// How the same recipe should move between two moments in one bag's life.
export function bagShift(then: PreparedBean, now: PreparedBean, slope: AgingSlope | null, rules: Rules = defaultRules): BagShift {
  const [before, after] = [features(then, rules), features(now, rules)];
  const drift = agingGrindDrift(now.effective_age_days, rules) - agingGrindDrift(then.effective_age_days, rules);
  const cap = Math.abs(rules.esp.aging_model.grind_drift_cap_steps);
  const learned = slope && slope.steps_per_day * (now.effective_age_days - then.effective_age_days);
  return {
    aging_steps: learned === null ? drift : Math.max(-cap, Math.min(cap, learned)),
    // Rounded, so a difference of 0.0000000000000001 isn't taken for the freezer.
    state_steps: pyRound(after.grind - before.grind - drift, 6),
    dose_g: after.dose - before.dose,
  };
}

// The largest dose that didn't leave a deep mark, and the dose to test next
// (02, coin test). Doses go up until one fails. If the first one fails, they go
// down until one passes.
export type CoinMark = 'none' | 'slight' | 'deep';
export function coinTest(results: { dose_g: number; mark: CoinMark }[], doses: number[], rules: Rules = defaultRules): { next: number | null; largest: number | null } {
  const { step_g } = rules.gear.machine.baskets.coin_test;
  const passed = results.filter((r) => r.mark !== 'deep').map((r) => r.dose_g);
  const failed = results.filter((r) => r.mark === 'deep').map((r) => r.dose_g);
  if (results.length === 0) return { next: doses[0], largest: null };
  if (passed.length === 0) {
    const lower = pyRound(Math.min(...failed) - step_g, 1);
    return { next: lower > 0 ? lower : null, largest: null };
  }
  const largest = Math.max(...passed);
  const next = failed.length > 0 ? null : (doses.find((d) => d > largest) ?? null);
  return { next, largest };
}
