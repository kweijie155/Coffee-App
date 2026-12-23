// What the brew timer shows: the recipe's steps, and where in them a brew is.
import { defaultRules, valveOpensAt, type BrewPlan, type FilterStep, type Rules } from '../engine';
import { range } from './words';

type Valve = 'closed' | 'open';
export interface BrewStep {
  at_s: number;
  say: string;
  valve: Valve;
}

// The unit stays on the same line as its number.
const unbroken = (text: string) => text.replace(' ', '\u00a0');
const recipeOf = (id: string, rules: Rules) => rules.fil.recipes.find((r) => r.id === id);
const timerOf = ({ technique }: Partial<BrewPlan>, rules: Rules) => (technique === undefined ? undefined : rules.fil.techniques[technique]?.timer);

// The steps for a plan: the valve can stay closed for longer than the recipe
// says, and another way of brewing has its own first step. Empty for a recipe
// whose steps have no times.
export function brewSteps(recipeId: string, plan: Partial<BrewPlan> = {}, rules: Rules = defaultRules): BrewStep[] {
  const recipe = recipeOf(recipeId, rules);
  const later = (valveOpensAt(recipeId, plan, rules) ?? 0) - (valveOpensAt(recipeId, {}, rules) ?? 0);
  const first = timerOf(plan, rules)?.first_step;
  const water = (s: FilterStep) => (s.to_g_range ? range(s.to_g_range, 'g') : `${s.to_g === recipe?.water_g ? (plan.water_g ?? s.to_g) : s.to_g} g`);
  let valve: Valve = 'open';
  return (recipe?.steps ?? []).flatMap((s) => {
    if (s.at_s === undefined) return [];
    valve = s.valve ?? valve;
    const pours = s.to_g !== undefined || s.to_g_range !== undefined;
    if (first && pours) return s.at_s === 0 ? { at_s: 0, say: first, valve } : [];
    return { at_s: s.at_s + (s.with_valve ? later : 0), say: (s.say ?? s.action).replace('{g}', () => unbroken(water(s))), valve };
  });
}

// What comes before the timer, and what starts it.
export function brewStart(recipeId: string, plan: Partial<BrewPlan> & Pick<BrewPlan, 'water_g'>, rules: Rules = defaultRules): { prepare: string | null; ready: string; button: string } {
  const timer = timerOf(plan, rules);
  return {
    prepare: timer?.prepare.replace('{g}', unbroken(`${plan.water_g} g`)) ?? recipeOf(recipeId, rules)?.prepare?.text ?? null,
    ready: timer?.ready ?? 'Tap as you start to pour',
    button: timer?.button ?? 'Start pouring',
  };
}

export interface BrewMoment {
  step: BrewStep;
  next: BrewStep | null;
  next_in_s: number | null; // counts down, and is never 0
  phase: 'steep' | 'drain' | 'inside' | 'late'; // inside: when it should be done draining
  level: number; // how full the screen is, 0 to 1: it fills until the valve opens, then drains
}

export function brewMoment(steps: BrewStep[], target: [number, number], elapsed: number): BrewMoment {
  const at = steps.findLastIndex((s) => s.at_s <= elapsed);
  const next = steps[at + 1] ?? null;
  const opens = steps.find((s) => s.valve === 'open')!.at_s;
  const phase = elapsed < opens ? 'steep' : elapsed < target[0] ? 'drain' : elapsed <= target[1] ? 'inside' : 'late';
  return {
    step: steps[at],
    next,
    next_in_s: next && Math.ceil(next.at_s - elapsed),
    phase,
    level: phase === 'steep' ? elapsed / opens : Math.max(0, 1 - (elapsed - opens) / (target[1] - opens)),
  };
}
