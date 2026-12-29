// What the brew timer shows: the recipe's steps, and where in them a brew is.
import { defaultRules, valveOpensAt, type BrewPlan, type FilterStep, type Rules } from '../engine';
import { range, unbroken } from './words';

type Valve = 'closed' | 'open';
export interface Pour {
  g: string; // "250 g", or nothing for a step that doesn't pour
  water: number; // how much of the brew's water is in by the end of it, 0 to 1
}
export interface BrewStep extends Pour {
  at_s: number;
  say: string;
  valve: Valve;
}

const recipeOf = (id: string, rules: Rules) => rules.fil.recipes.find((r) => r.id === id);
const timerOf = ({ technique }: Partial<BrewPlan>, rules: Rules) => (technique === undefined ? undefined : rules.fil.techniques[technique]?.timer);

// The steps for a plan: the valve can stay closed for longer than the recipe
// says, and another way of brewing has its own first step, with all the water in
// before it. Empty for a recipe whose steps have no times.
export function brewSteps(recipeId: string, plan: Partial<BrewPlan> = {}, rules: Rules = defaultRules): BrewStep[] {
  const recipe = recipeOf(recipeId, rules);
  const later = (valveOpensAt(recipeId, plan, rules) ?? 0) - (valveOpensAt(recipeId, {}, rules) ?? 0);
  const first = timerOf(plan, rules)?.first_step;
  const pours = (s: FilterStep) => (s.to_g_range ? range(s.to_g_range, 'g') : s.to_g === undefined ? '' : `${s.to_g === recipe?.water_g ? (plan.water_g ?? s.to_g) : s.to_g} g`);
  let valve: Valve = 'open';
  let water = first ? 1 : 0;
  return (recipe?.steps ?? []).flatMap((s) => {
    if (s.at_s === undefined) return [];
    valve = s.valve ?? valve;
    const g = unbroken(pours(s));
    if (first && g) return s.at_s === 0 ? { at_s: 0, say: first, valve, g: '', water } : [];
    if (g) water = (s.to_g ?? s.to_g_range![1]) / recipe!.water_g!;
    return { at_s: s.at_s + (s.with_valve ? later : 0), say: (s.say ?? s.action).replace('{g}', () => g), valve, g, water };
  });
}

export interface BrewStart {
  prepare: string | null;
  check: string | null; // what should be done by now, for a last look at the brewer
  ready: string;
  button: string;
  brewer: { coffee: boolean; water: number; lines: Pour[] }; // what is in it, and how far to pour
}

// What comes before the timer, and what starts it.
export function brewStart(recipeId: string, plan: Partial<BrewPlan> & Pick<BrewPlan, 'water_g'>, rules: Rules = defaultRules): BrewStart {
  const timer = timerOf(plan, rules);
  const all = unbroken(`${plan.water_g} g`);
  const { text: usual = null, check = null } = recipeOf(recipeId, rules)?.prepare ?? {};
  // More than two marks would lie over each other, high up in the cone.
  const pours = brewSteps(recipeId, plan, rules).filter((s) => s.g).filter((_, i, all) => i === 0 || i === all.length - 1);
  return {
    prepare: timer?.prepare.replace('{g}', all) ?? usual,
    check: timer?.check.replace('{g}', all) ?? check,
    ready: timer?.ready ?? 'Tap as you start to pour',
    button: timer?.button ?? 'Start pouring',
    brewer: timer ? { coffee: false, water: 1, lines: [{ g: all, water: 1 }] } : { coffee: true, water: 0, lines: pours },
  };
}

const HAND_S = 15; // how long the picture shows a stir or a swirl

export interface BrewMoment {
  step: BrewStep;
  next: BrewStep | null;
  next_in_s: number | null; // counts down, and is never 0
  phase: 'steep' | 'drain' | 'inside' | 'late'; // steep: there is a step to come. inside: when it should be done draining
  water: number; // how much of the brew's water is in the brewer
  line: number; // how high it comes with this pour
  served: number; // how much has run through, into the server
  wet: number; // how high the water has stood until now
  blooms: boolean; // the coffee swells: the first water is in, and it waits for the next
  waited: number; // how much of the wait for the next step is over, 0 to 1
  hand: 'stir' | 'swirl' | null; // what K does now, besides pouring
}

// Behind the closed valve the water stays. With the valve open it has run through
// by the next pour, and after the last one by the time the brew should be done.
// pours: how long the water of one pour takes to go in, when the valve is open.
function levels(steps: BrewStep[], done: number, elapsed: number, pours: number): Pick<BrewMoment, 'water' | 'line' | 'served' | 'wet'> {
  const flows = steps.filter((s, i) => i === 0 || s.g || s.valve !== steps[i - 1].valve);
  let [poured, held, wet] = [0, 0, 0]; // before the pour
  for (const [i, { at_s, water: after, valve }] of flows.entries()) {
    const full = held + after - poured;
    const ends = flows[i + 1]?.at_s ?? done;
    const lasts = Math.max(1, ends - at_s);
    const rise = valve === 'open' && after > poured ? Math.min(pours, lasts / 2) : 0;
    const left = (s: number) => (valve === 'closed' ? full : full * Math.max(0, 1 - s / lasts));
    const line = left(rise);
    if (elapsed >= ends && i < flows.length - 1) {
      [poured, held, wet] = [after, valve === 'open' ? 0 : full, Math.max(wet, line)];
      continue;
    }
    const since = elapsed - at_s;
    if (since >= rise) return { water: left(since), line, served: after - left(since), wet: Math.max(wet, line) };
    const water = held + ((line - held) * since) / rise;
    return { water, line, served: poured + ((after - poured) * since) / rise - water, wet: Math.max(wet, water) };
  }
  return { water: 0, line: 0, served: 0, wet: 0 };
}

export function brewMoment(steps: BrewStep[], target: [number, number], elapsed: number, pours = 0): BrewMoment {
  const at = steps.findLastIndex((s) => s.at_s <= elapsed);
  const step = steps[at];
  const next = steps[at + 1] ?? null;
  const since = elapsed - step.at_s;
  const [, hand = null] = step.say.toLowerCase().match(/\b(stir|swirl)/) ?? [];
  const by_hand = since - (step.g ? pours : 0); // first the water goes in
  const [first, second] = steps.filter((s) => s.g);
  return {
    step,
    next,
    next_in_s: next && Math.ceil(next.at_s - elapsed),
    phase: next ? 'steep' : elapsed < target[0] ? 'drain' : elapsed <= target[1] ? 'inside' : 'late',
    ...levels(steps, target[1], elapsed, pours),
    waited: Math.min(1, since / ((next?.at_s ?? target[0]) - step.at_s)),
    blooms: second !== undefined && elapsed >= first.at_s + pours && elapsed < second.at_s,
    hand: by_hand >= 0 && by_hand < HAND_S ? (hand as BrewMoment['hand']) : null,
  };
}
