// The settings for the next shot of a bag: the engine's recipe to begin with,
// then whatever the last shot's suggestion says, adjusted for the drink.
import {
  allowedState,
  defaultRules,
  drinkTarget,
  limitYield,
  pyRound,
  replayFeedback,
  timeWindow,
  type DrinkTarget,
  type DrinkType,
  type FeedbackBag,
  type Recommendation,
  type RoastClass,
  type Rules,
  type ShotPlan,
  type Suggestion,
} from '../engine';
import type { Bean, Settings, Shot } from '../storage/types';

export interface NextShot {
  plan: ShotPlan;
  yield_range_g: [number, number];
  time_window_s: [number, number];
  drink: DrinkTarget | null;
  after: Suggestion | null; // the suggestion this plan follows; null on a new bag
  headline: string | null; // that suggestion in a line, true for this drink
  note: string | null; // why the card doesn't show the bag's own preset
}

export function feedbackBag(bean: Bean, settings: Settings): FeedbackBag {
  return {
    roast_class: bean.roast_class_resolved,
    origin: bean.origin_country,
    decaf: bean.decaf,
    basket_rated_g: settings.basket_rated_g,
    chirp_point: settings.chirp_point,
  };
}

export const byTime = (a: Pick<Shot, 'timestamp'>, b: Pick<Shot, 'timestamp'>) => Date.parse(a.timestamp) - Date.parse(b.timestamp);

// One suggestion per shot, oldest first.
export function suggestionsFor(shots: Shot[], bean: Bean, settings: Settings, rules: Rules = defaultRules): Suggestion[] {
  return replayFeedback([...shots].sort(byTime), feedbackBag(bean, settings), rules);
}

export function nextShot(
  rec: Recommendation,
  shots: Shot[],
  suggestions: Suggestion[],
  drink: DrinkType,
  roast: RoastClass,
  warmupMinutes: number | null, // null when K hasn't tapped Machine on
  rules: Rules = defaultRules,
): NextShot {
  const base = rec.espresso;
  const ordered = [...shots].sort(byTime);
  const last = ordered.at(-1);
  const after = suggestions.at(-1) ?? null;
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
  if (last && after) {
    plan = { ...after.next };
    learnedRatio = plan.yield_g / plan.dose_g - usualRatio(last.drink_type, plan.dose_g);
  }

  // Some drinks ask for their own flush level. It comes and goes with the drink,
  // but only while the shots haven't taught another temperature: a step cooler
  // that K was told to take must not be undone by the next suggestion.
  const drinkFor = target(drink, plan.dose_g);
  const wanted = drinkFor?.flush_level;
  const lastWanted = last && target(last.drink_type, plan.dose_g)?.flush_level;
  if (after?.variable !== 'temperature' && wanted !== lastWanted) {
    if (lastWanted && isAt({ ...baseState, flush_level: lastWanted }, plan)) {
      const own = ordered.findLast((s) => !target(s.drink_type, s.dose_g)?.flush_level) ?? baseState;
      plan = { ...plan, tca_preset: own.tca_preset, flush_level: own.flush_level };
    }
    if (wanted && isAt(baseState, plan)) plan.flush_level = wanted;
  }
  // For the same drink again, the suggestion's own number stands.
  if (!sameDrink) {
    plan.yield_g = limitYield(pyRound(plan.dose_g * (usualRatio(drink, plan.dose_g) + learnedRatio)), plan.dose_g, rules);
  }

  // Preset 4 needs a very light roast and a well warmed machine, every time.
  let note: string | null = null;
  const state = allowedState({ preset: plan.tca_preset, level: plan.flush_level }, { roast_class: roast, warmup_minutes: warmupMinutes }, rules);
  if (state.preset !== plan.tca_preset) {
    const { warmup_minutes_ge: wait } = rules.esp.tca_mapping.preset_4_rule;
    note = `Your last setting was preset ${plan.tca_preset}, which needs the machine on for ${wait} min. Use preset ${state.preset} until then.${warmupMinutes === null ? ' Tap Machine on when you switch it on, so the app can count.' : ''}`;
    plan = { ...plan, tca_preset: state.preset, flush_level: state.level };
  }

  // The suggestion was written for the last drink, whose yield may differ.
  let headline = after?.title ?? null;
  if (after?.kind === 'dialed') headline = sameDrink ? 'Dialed in: repeat this' : 'Dialed in: only the yield changes for this drink';
  if (after?.variable === 'yield' && !sameDrink) headline = after.title.replace(/stop at \d+ g/, `stop at ${plan.yield_g} g`);

  const tolerance = rules.esp.yield_tolerance_g.value;
  return {
    plan,
    yield_range_g: [plan.yield_g - tolerance, plan.yield_g + tolerance],
    time_window_s: timeWindow(plan.dose_g, plan.yield_g, rules),
    drink: drinkFor,
    after,
    headline,
    note,
  };
}

// The settings of the last balanced shot, if this bag has one.
export function dialedShot(shots: Shot[], suggestions: Suggestion[]): Shot | null {
  const ordered = [...shots].sort(byTime);
  const i = suggestions.findLastIndex((s) => s.kind === 'dialed');
  return i < 0 ? null : ordered[i];
}
