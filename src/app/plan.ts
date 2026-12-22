// The settings for the next shot of a bag: the engine's recipe to begin with,
// then whatever the last shot's suggestion says, adjusted for the drink.
import {
  defaultRules,
  drinkTarget,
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
    // A flush level that only the last drink asked for doesn't carry over.
    if (after.variable !== 'temperature' && target(last.drink_type, plan.dose_g)?.flush_level) {
      const own = ordered.findLast((s) => !target(s.drink_type, s.dose_g)?.flush_level);
      plan.tca_preset = own?.tca_preset ?? base.tca_preset;
      plan.flush_level = own?.flush_level ?? base.flush_level;
    }
  }

  const drinkFor = target(drink, plan.dose_g);
  // For the same drink again, the suggestion's own number stands.
  if (last?.drink_type !== drink) {
    plan.yield_g = pyRound(plan.dose_g * (usualRatio(drink, plan.dose_g) + learnedRatio));
  }
  if (drinkFor?.flush_level && after?.variable !== 'temperature') plan.flush_level = drinkFor.flush_level;

  // The suggestion was written for the last drink, whose yield may differ.
  let headline = after?.title ?? null;
  const sameDrink = last?.drink_type === drink;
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
  };
}

// The settings of the last balanced shot, if this bag has one.
export function dialedShot(shots: Shot[], suggestions: Suggestion[]): Shot | null {
  const ordered = [...shots].sort(byTime);
  const i = suggestions.findLastIndex((s) => s.kind === 'dialed');
  return i < 0 ? null : ordered[i];
}
