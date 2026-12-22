// The grind K sets by sliding the dial on Today, instead of the recipe's.
import { defaultRules, finestSetting, pyRound, roundTo, type Rules } from '../engine';

type Limits = [finest: number, coarsest: number];

// Lower is finer. The finest end stays clear of where the burrs touch, once K
// has told the app where that is.
export const grindLimits = (chirpPoint: number | null, rules: Rules = defaultRules): Limits => [finestSetting(chirpPoint, rules), rules.gear.grinder.dial.max];

const within = (v: number, [finest, coarsest]: Limits) => Math.min(coarsest, Math.max(finest, v));

// The nearest mark the recipes use, so K's setting and the app's can match.
export const snapGrind = (v: number, limits: Limits, rules: Rules = defaultRules): number => within(roundTo(v, rules.gear.grinder.dial.recommended_resolution), limits);

// One mark coarser (1) or finer (-1). A setting between two marks goes to the
// nearest one on that side.
export function notch(v: number, way: 1 | -1, limits: Limits, rules: Rules = defaultRules): number {
  const mark = snapGrind(v, limits, rules);
  return Math.sign(mark - v) === way ? mark : snapGrind(mark + way * rules.gear.grinder.dial.recommended_resolution, limits, rules);
}

// "2 steps coarser", or null when nothing moved.
export function grindChange(from: number, to: number, rules: Rules = defaultRules): string | null {
  const moved = pyRound((to - from) / rules.gear.grinder.dial.step_unit, 1);
  return moved === 0 ? null : `${Math.abs(moved)} ${Math.abs(moved) === 1 ? 'step' : 'steps'} ${moved > 0 ? 'coarser' : 'finer'}`;
}

// What to do with the grind next, in a few words: said next to the dial, always.
export const grindAdvice = (last: number | null, next: number, rules: Rules = defaultRules): string =>
  last === null ? 'start here' : (grindChange(last, next, rules) ?? 'keep it');

// K's settings, one for each bag and way of brewing. Each counts until the next
// shot of the bag is logged: the suggestion after that starts from what the shot
// really used.
export type OwnGrinds = Record<string, { value: number; after: string | null }>;

export const ownGrind = (all: OwnGrinds, key: string, lastShotId: string | null): number | null => (all[key]?.after === lastShotId ? all[key].value : null);

export function withOwnGrind(all: OwnGrinds, key: string, value: number, recipe: number, lastShotId: string | null): OwnGrinds {
  const { [key]: _old, ...rest } = all;
  return value === recipe ? rest : { ...rest, [key]: { value, after: lastShotId } };
}
