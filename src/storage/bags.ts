// Bag dates, and turning a saved bag into what the engine needs.
import type { BeanInput, UserProfile } from '../engine';
import { daysBetween, localDate } from '../lib/dates';
import type { Bag, Bean, Settings } from './types';

// Days this bag has spent in the freezer up to today.
export function frozenDays(bag: Pick<Bag, 'freezer'>, today: string): number {
  return bag.freezer.reduce((sum, stay) => sum + Math.max(0, daysBetween(stay.in, stay.out ?? today)), 0);
}

export const isFrozen = (bag: Pick<Bag, 'freezer'>) => bag.freezer.some((stay) => stay.out === null);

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

export function userProfile(settings: Settings): UserProfile {
  return {
    filter_recipe_id: settings.filter_recipe_id,
    basket_rated_g: settings.basket_rated_g,
    chirp_point: settings.chirp_point,
    feed_method: settings.feed_method,
    espresso_rpm: settings.espresso_rpm,
    // Anchors arrive with calibration in milestone 5. Until then every recipe
    // starts from the default anchor and says it is uncalibrated.
    espresso_anchor: null,
    filter_anchor: null,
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
