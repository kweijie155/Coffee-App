// The settings for the next shot of a bag: the engine's recipe to begin with,
// then whatever the last shot's suggestion says, adjusted for the drink and for
// how the beans have changed since.
import {
  allowedState,
  defaultRules,
  doseLimits,
  drinkTarget,
  finestSetting,
  limitYield,
  pyRound,
  roundTo,
  shiftWindow,
  timeWindow,
  type BrewPlan,
  type BrewSuggestion,
  type DrinkTarget,
  type DrinkType,
  type Recommendation,
  type RoastClass,
  type Rules,
  type ShotPlan,
  type Suggestion,
} from '../engine';
import type { Brew, Shot } from '../storage/types';
import type { BrewLog, FilterLearning } from './filterLearning';
import { dayOf } from '../lib/dates';
import { grindChange } from './grind';
import type { BagLearning, BagLog } from './learning';
import { dayCount, range } from './words';

export interface NextShot {
  plan: ShotPlan;
  yield_range_g: [number, number];
  time_window_s: [number, number];
  drink: DrinkTarget | null;
  after: Suggestion | null; // the suggestion this plan follows; null on a new bag
  headline: string | null; // that suggestion in a line, true for this drink
  note: string | null; // what to know about the preset, when it isn't simply the one in use
  drift: string | null; // why it isn't simply that suggestion: the beans or the basket changed
}

// The recipe after a shot, with a dose the basket can take. The dose of the last
// shot can be outside it when K dosed freely, or tested the basket again since.
// Then only the dose changes, and any other change waits for the next taste.
export function fitBasket(after: Suggestion, ratedG: number | null, rules: Rules = defaultRules): { plan: ShotPlan; title: string; why: string } | null {
  if (ratedG === null) return null;
  const limits = doseLimits(ratedG, rules);
  const dose_g = pyRound(Math.max(limits[0], Math.min(limits[1], after.next.dose_g)), 1);
  if (dose_g === after.next.dose_g) return null;
  const from = after.kind === 'dialed' ? after.next : after.hold;
  return {
    plan: { ...from, dose_g, yield_g: limitYield(pyRound((dose_g * from.yield_g) / from.dose_g), dose_g, rules) },
    title: `Use ${dose_g} g of coffee`,
    why: `Your basket takes ${range(limits, 'g')}. The yield follows the dose.`,
  };
}

export function nextShot(
  rec: Recommendation,
  { log, shift, source, repeats }: Pick<BagLearning, 'log' | 'shift' | 'source' | 'repeats'>,
  drink: DrinkType,
  roast: RoastClass,
  warmupMinutes: number | null, // null when K hasn't tapped Machine on
  chirpPoint: number | null = null,
  basketRatedG: number | null = null,
  rules: Rules = defaultRules,
): NextShot {
  const base = rec.espresso;
  const last = log.shots.at(-1);
  const after = log.suggestions.at(-1) ?? null;
  const target = (d: DrinkType, dose: number) => drinkTarget(d, dose, roast, rules);
  // Each drink has its own usual ratio. What the shots taught (say, 0.25 longer)
  // is added to it, so a flat white's short shot doesn't shorten the next
  // straight espresso.
  const usualRatio = (d: DrinkType, dose: number) => {
    const t = target(d, dose);
    return t ? (t.ratio_range[0] + t.ratio_range[1]) / 2 : base.ratio;
  };

  const sameDrink = last?.drink_type === drink;
  const baseState = { tca_preset: base.tca_preset, flush_level: base.flush_level };
  const isAt = (state: typeof baseState, p: ShotPlan) => p.tca_preset === state.tca_preset && p.flush_level === state.flush_level;

  let plan: ShotPlan = {
    dose_g: base.dose_g,
    yield_g: base.yield_g,
    grind_setting: base.grind_setting,
    tca_preset: base.tca_preset,
    flush_level: base.flush_level,
  };
  let learnedRatio = 0;
  let moved: Moved | null = null;
  const fitted = after && fitBasket(after, basketRatedG, rules);
  if (last && after) {
    plan = { ...(fitted?.plan ?? after.next) };
    learnedRatio = plan.yield_g / plan.dose_g - usualRatio(last.drink_type, plan.dose_g);
    if (shift) ({ plan, moved } = followBeans(plan, shift, after.kind === 'dialed', base.dose_g, chirpPoint, rules));
  }

  // Some drinks ask for their own flush level. It comes and goes with the drink,
  // but only while the shots haven't taught another temperature: a step cooler
  // that K was told to take must not be undone by the next suggestion.
  const drinkFor = target(drink, plan.dose_g);
  const wanted = drinkFor?.flush_level;
  const lastWanted = last && target(last.drink_type, plan.dose_g)?.flush_level;
  if ((fitted || after?.variable !== 'temperature') && wanted !== lastWanted) {
    if (lastWanted && isAt({ ...baseState, flush_level: lastWanted }, plan)) {
      const own = log.shots.findLast((s) => !target(s.drink_type, s.dose_g)?.flush_level) ?? baseState;
      plan = { ...plan, tca_preset: own.tca_preset, flush_level: own.flush_level };
    }
    if (wanted && isAt(baseState, plan)) plan.flush_level = wanted;
  }
  // For the same drink again, the suggestion's own number stands.
  if (!sameDrink) {
    plan.yield_g = limitYield(pyRound(plan.dose_g * (usualRatio(drink, plan.dose_g) + learnedRatio)), plan.dose_g, rules);
  }

  // Another preset has to wait until the machine is switched on again.
  let note = last && after?.variable === 'temperature' && after.next.tca_preset !== last.tca_preset ? after.note : null;
  // Preset 4 needs a very light roast and a well warmed machine, every time.
  const state = allowedState({ preset: plan.tca_preset, level: plan.flush_level }, { roast_class: roast, warmup_minutes: warmupMinutes }, rules);
  if (state.preset !== plan.tca_preset) {
    const { warmup_minutes_ge: wait } = rules.esp.tca_mapping.preset_4_rule;
    note = `Your last setting was preset ${plan.tca_preset}, which needs the machine on for ${wait} min. Use preset ${state.preset} until then.${warmupMinutes === null ? ' Tap Machine on when you switch it on, so the app can count.' : ''}`;
    plan = { ...plan, tca_preset: state.preset, flush_level: state.level };
  }

  // The suggestion was written for the last drink, whose yield may differ.
  let headline = after?.title ?? null;
  const same = repeats ? `Your shot of ${dayOf(repeats.timestamp)}` : after?.kind === 'dialed' ? 'Dialed in' : null;
  if (same) headline = !sameDrink ? `${same}: only the yield changes for this drink` : repeats ? `${same} again` : `${same}: repeat this`;
  if (after?.variable === 'yield' && !sameDrink) headline = after.title.replace(/\d+ g in the cup/, `${plan.yield_g} g in the cup`);

  // What the beans changed since, in the headline when that is the only change.
  let drift: string | null = null;
  if (moved && !fitted && same) {
    headline = `${same}: ${moved.what}`;
    drift = `${moved.why[0].toUpperCase()}${moved.why.slice(1)}.`;
  } else if (moved && !fitted && after?.variable === 'grind') {
    const change = grindChange(last!.grind_setting, plan.grind_setting, rules);
    headline = change ? `Grind ${change}` : 'Keep the grind as it is';
    drift = `${grindChange(last!.grind_setting, after.next.grind_setting, rules)} for the taste, ${moved.what} because ${moved.why}.`;
  } else if (moved) drift = `Also ${moved.what}, because ${moved.why}.`;
  if (fitted) {
    headline = fitted.title;
    drift = [fitted.why, drift].filter(Boolean).join(' ');
  }

  const tolerance = rules.esp.yield_tolerance_g.value;
  return {
    plan,
    yield_range_g: [plan.yield_g - tolerance, plan.yield_g + tolerance],
    time_window_s: shiftWindow(timeWindow(plan.dose_g, plan.yield_g, rules), after?.window_shift_s ?? source?.window_shift_s ?? 0),
    drink: drinkFor,
    after,
    headline,
    note,
    drift,
  };
}

interface Moved {
  what: string; // "2 steps coarser"
  why: string; // "the beans are frozen now"
}

// A recipe moved to how the beans are today. Age only moves a recipe that was
// balanced: while a bag is still being dialed in, each suggestion changes one
// thing, and the next taste shows the age anyway. Beans that went into the
// freezer, or came out, need another grind either way (07, "Frozen").
function followBeans(old: ShotPlan, shift: NonNullable<BagLearning['shift']>, dialed: boolean, recipeDose: number, chirpPoint: number | null, rules: Rules): { plan: ShotPlan; moved: Moved | null } {
  const { dial } = rules.gear.grinder;
  const steps = shift.state_steps + (dialed ? shift.aging_steps : 0);
  // Only a real shift is rounded: K's own setting may lie between two marks.
  const wanted = steps === 0 ? old.grind_setting : roundTo(old.grind_setting + dial.step_unit * steps, dial.recommended_resolution);
  const grind_setting = Math.min(dial.max, Math.max(finestSetting(chirpPoint, rules), wanted));
  // The extra dose for an old bag, up to the most today's recipe allows.
  const moreDose = dialed && shift.dose_g > 0 && old.dose_g < recipeDose;
  const dose_g = moreDose ? Math.min(recipeDose, pyRound(old.dose_g + shift.dose_g, 1)) : old.dose_g;
  const yield_g = moreDose ? pyRound((dose_g * old.yield_g) / old.dose_g) : old.yield_g;

  const changes = [
    grindChange(old.grind_setting, grind_setting, rules),
    moreDose && `${pyRound(dose_g - old.dose_g, 1)} g more coffee`,
  ].filter(Boolean);
  const state = shift.state_steps > 0 ? 'the beans are frozen now' : 'the beans are no longer frozen';
  const why = shift.state_steps !== 0 ? state : `the beans are ${dayCount(Math.abs(shift.days))} ${shift.days < 0 ? 'fresher' : 'older'} now`;
  return {
    plan: { ...old, grind_setting, dose_g, yield_g },
    moved: changes.length ? { what: changes.join(', '), why } : null,
  };
}

// The last balanced shot in a log, if there is one.
export const dialedShot = (log: BagLog): Shot | null => log.shots[log.suggestions.findLastIndex((s) => s.kind === 'dialed')] ?? null;

// --- Filter --------------------------------------------------------------------

export interface NextBrew {
  plan: BrewPlan;
  after: BrewSuggestion | null; // the suggestion this plan follows; null on a new bag
  headline: string | null;
  why: string | null; // the reason for the headline
}

// The settings for the next brew: the recipe to begin with, then whatever the
// last brew's suggestion says. A coffee K dialed in before begins with that
// brew's own settings (learning.same_coffee).
export function nextBrew(rec: Recommendation, { log, again, repeats }: Pick<FilterLearning, 'log' | 'again' | 'repeats'>): NextBrew {
  const after = log.suggestions.at(-1);
  const same = repeats ? `Your brew of ${dayOf(repeats.timestamp)} again` : 'Dialed in: repeat this';
  if (after) return { plan: after.next, after, headline: repeats || after.kind === 'dialed' ? same : after.title, why: after.reason };
  const { dose_g, water_g, water_temp_c, grind_setting } = rec.filter;
  return {
    plan: again?.plan ?? { dose_g: dose_g!, water_g: water_g!, water_temp_c, grind_setting },
    after: null,
    headline: again ? 'Start with your last recipe' : null,
    why: again ? `Your brew of this coffee on ${dayOf(again.brew.timestamp)} tasted balanced.` : null,
  };
}

export const dialedBrew = (log: BrewLog): Brew | null => log.brews[log.suggestions.findLastIndex((s) => s.balanced)] ?? null;
