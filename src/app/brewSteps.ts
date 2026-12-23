// What the brew timer shows: the recipe's steps, and where in them a brew is.
import { defaultRules, valveOpensAt, type BrewPlan, type FilterStep, type Rules } from '../engine';
import { range } from './words';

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

// The unit stays on the same line as its number.
const unbroken = (text: string) => text.replace(' ', '\u00a0');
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
  return {
    prepare: timer?.prepare.replace('{g}', all) ?? usual,
    check: timer?.check.replace('{g}', all) ?? check,
    ready: timer?.ready ?? 'Tap as you start to pour',
    button: timer?.button ?? 'Start pouring',
    brewer: timer ? { coffee: false, water: 1, lines: [{ g: all, water: 1 }] } : { coffee: true, water: 0, lines: brewSteps(recipeId, plan, rules).filter((s) => s.g) },
  };
}

export interface BrewMoment {
  step: BrewStep;
  next: BrewStep | null;
  next_in_s: number | null; // counts down, and is never 0
  phase: 'steep' | 'drain' | 'inside' | 'late'; // inside: when it should be done draining
  water: number; // how much of it is in the brewer: up to the step's line, and less and less once the valve is open
  waited: number; // how much of the wait for the next step is over, 0 to 1
  stir: boolean; // time to stir, for as long as the recipe's last stir takes
}

export function brewMoment(steps: BrewStep[], target: [number, number], elapsed: number): BrewMoment {
  const at = steps.findLastIndex((s) => s.at_s <= elapsed);
  const step = steps[at];
  const next = steps[at + 1] ?? null;
  const valve = steps.findIndex((s) => s.valve === 'open');
  const opens = steps[valve].at_s;
  const since = elapsed - step.at_s;
  const phase = elapsed < opens ? 'steep' : elapsed < target[0] ? 'drain' : elapsed <= target[1] ? 'inside' : 'late';
  return {
    step,
    next,
    next_in_s: next && Math.ceil(next.at_s - elapsed),
    phase,
    water: phase === 'steep' ? step.water : Math.max(0, 1 - (elapsed - opens) / (target[1] - opens)),
    waited: Math.min(1, since / ((next?.at_s ?? target[0]) - step.at_s)),
    stir: phase === 'steep' && !step.g && since < opens - steps[valve - 1].at_s,
  };
}
