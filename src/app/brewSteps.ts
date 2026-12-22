// What the brew timer shows: the recipe's steps, and where in them a brew is.
import { defaultRules, type FilterStep, type Rules } from '../engine';
import { range } from './words';

type Valve = 'closed' | 'open';
export interface BrewStep {
  at_s: number;
  say: string;
  valve: Valve;
}

// The unit stays on the same line as its number.
const water = (s: FilterStep) => (s.to_g_range ? range(s.to_g_range, 'g') : s.to_g === undefined ? '' : `${s.to_g} g`).replace(' ', '\u00a0');

// Empty for a recipe whose steps have no times.
export function brewSteps(recipeId: string, rules: Rules = defaultRules): BrewStep[] {
  let valve: Valve = 'open';
  return (rules.fil.recipes.find((r) => r.id === recipeId)?.steps ?? []).flatMap((s) => {
    if (s.at_s === undefined) return [];
    valve = s.valve ?? valve;
    return { at_s: s.at_s, say: (s.say ?? s.action).replace('{g}', water(s)), valve };
  });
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
