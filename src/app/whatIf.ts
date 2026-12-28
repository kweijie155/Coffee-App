// "What if I grind it there?" While K turns the ring, the app says how long the shot
// would take. It starts from the last shot of the bag and goes by how much the grinder
// changes the time: what K's own shots have shown, or the usual value until then.
import { defaultRules, pyRound, timeAt, usableTimes, type Rules, type ShotPlan } from '../engine';
import type { Bag, Bean, Shot } from '../storage/types';
import { beansSince, type BagLearning, type LearningLog } from './learning';

export interface Basis {
  shot: Shot;
  b: number; // how much the time falls per step coarser
  sure: boolean; // from K's own shots
  older: number; // where the dial stands today for what that shot had, in dial numbers further on
}

// The shot to start from: the last one with the dose of the recipe that says something
// about the grind. Null when there is none.
export function basis(log: LearningLog, bag: Bag, bean: Bean, learning: Pick<BagLearning, 'log' | 'learned'>, plan: ShotPlan, now: Date, rules: Rules = log.rules): Basis | null {
  const weighed = learning.log.shots.map((s) => ({ ...s, weight: log.weights.get(s.id) }));
  const near = rules.esp.same_inputs.dose_g;
  const shot = usableTimes(weighed, log.data.settings.espresso_rpm ?? null, rules).findLast((s) => pyRound(Math.abs(s.dose_g - plan.dose_g), 6) <= near);
  if (!shot) return null;
  const since = beansSince(log, bag, bean, shot, now, rules);
  const { sensitivity } = learning.learned;
  return {
    shot,
    b: sensitivity?.b ?? rules.esp.sensitivity_model.b_prior_per_step,
    sure: sensitivity !== undefined,
    older: (since.aging_steps + since.state_steps) * rules.gear.grinder.dial.step_unit,
  };
}

export interface Expected {
  time_s: number;
  words: string; // "about 26 s"
  fits: 'fast' | 'right' | 'slow'; // against the time window
  place: number; // on a scale from 0 to 1, for the picture
  band: [number, number]; // the time window on it
}

// Each step on the dial makes the time so many percent longer, so on this scale it
// moves the mark by about the same every time.
function placeOf(time: number, [from, to]: number[]): number {
  return Math.min(1, Math.max(0, Math.log(time / from) / Math.log(to / from)));
}

export function expected({ shot, b, sure, older }: Basis, setting: number, yieldG: number, window: [number, number], rules: Rules = defaultRules): Expected {
  // Outside these times the app doesn't learn how the grinder reacts, so it has no number there.
  const known = rules.esp.guardrails.no_sensitivity_update_if_time_s_outside;
  const time_s = timeAt(shot, setting - older, yieldG, b, rules);
  const shown = pyRound(time_s);
  const words = time_s < known[0] ? `under ${known[0]} s` : time_s > known[1] ? `over ${known[1]} s` : `${sure ? 'about' : 'roughly'} ${shown} s`;
  return {
    time_s,
    words,
    fits: shown < window[0] ? 'fast' : shown > window[1] ? 'slow' : 'right',
    place: placeOf(time_s, known),
    band: [placeOf(window[0], known), placeOf(window[1], known)],
  };
}
