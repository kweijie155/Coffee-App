// Bag dates, and turning a saved bag into what the engine needs.
import type { BeanInput, Learned, UserProfile } from '../engine';
import { daysBetween, localDate } from '../lib/dates';
import type { Anchor, Bag, Bean, Settings, Shot } from './types';

// Days this bag had spent in the freezer up to a day, today or earlier.
export function frozenDays(bag: Pick<Bag, 'freezer'>, day: string): number {
  return bag.freezer.reduce((sum, stay) => sum + Math.max(0, daysBetween(stay.in, stay.out !== null && stay.out < day ? stay.out : day)), 0);
}

export const isFrozen = (bag: Pick<Bag, 'freezer'>) => bag.freezer.some((stay) => stay.out === null);

// How the beans are kept now, as a shot or brew records it.
export function beanState(bag: Bag, settings: Settings): Pick<Shot, 'bean_state' | 'frozen' | 'storage_temp_c' | 'open_date'> {
  const frozen = isFrozen(bag);
  return { bean_state: frozen ? 'frozen' : 'room', frozen, storage_temp_c: settings.storage_temp_c, open_date: bag.open_date };
}

// Ages are worked out from "now" every time, in whole local days, so a recipe is
// never based on yesterday's age.
export function beanInput(bean: Bean, bag: Bag, settings: Settings, now: Date): BeanInput {
  const today = localDate(now);
  const daysOffRoast = Math.max(0, daysBetween(bag.roast_date, today));
  return {
    id: bean.id,
    roast_class: bean.roast_class_resolved,
    roast_confidence: bean.roast_class_confidence,
    process: bean.process_normalised,
    altitude_min: bean.altitude_masl.min,
    altitude_max: bean.altitude_masl.max,
    decaf: bean.decaf,
    species: bean.species,
    frozen: isFrozen(bag),
    days_off_roast: daysOffRoast,
    days_room: Math.max(0, daysOffRoast - frozenDays(bag, today)),
    storage_temp_c: settings.storage_temp_c,
  };
}

// The size the dose follows: the stamped size, or the largest dose that passed
// the coin test (07, "Dose"). With both, the smaller one, because a puck screen
// takes up room that the stamp doesn't know about (02).
export function basketRating(s: Pick<Settings, 'basket_rated_g' | 'max_dose_passing_coin_test_g'>): number | null {
  const known = [s.basket_rated_g, s.max_dose_passing_coin_test_g].filter((n) => n !== null);
  return known.length ? Math.min(...known) : null;
}

// What the engine needs to know about K. Without an anchor, the recipe starts
// from the default one and says it is uncalibrated.
type Recipes = Pick<UserProfile, 'espresso_source' | 'filter_anchor' | 'filter_prior' | 'filter_again'> & { filter_recipe_id?: string };
export function userProfile(settings: Settings, anchor: Anchor | null = null, learned?: Learned, recipes: Recipes = {}): UserProfile {
  return {
    filter_recipe_id: settings.filter_recipe_id,
    basket_rated_g: basketRating(settings),
    chirp_point: settings.chirp_point,
    feed_method: settings.feed_method,
    espresso_rpm: settings.espresso_rpm,
    espresso_anchor: anchor?.setting ?? null,
    anchor_context: anchor?.context ?? null,
    learned,
    ...recipes,
  };
}

// A bag with its status changed, keeping freezer and open dates right.
export function moveBag(bag: Bag, to: Bag['status'], today: string): Bag {
  const next: Bag = { ...bag, status: to, freezer: bag.freezer.map((s) => ({ ...s })) };
  if (to === 'frozen' && !isFrozen(bag)) next.freezer.push({ in: today, out: null });
  if (to === 'active') {
    for (const stay of next.freezer) stay.out ??= today;
    next.open_date ??= today;
  }
  next.finished_date = to === 'finished' ? today : null;
  return next;
}
