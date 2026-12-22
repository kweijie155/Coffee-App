import { describe, expect, it } from 'vitest';
import { recommend, type DrinkType } from '../engine';
import { beanInput, userProfile } from '../storage/bags';
import { defaultSettings } from '../storage/db';
import { bag, bean, shot } from '../storage/testData';
import type { AppEvent, Bean, Shot } from '../storage/types';
import { dialedShot, nextShot, suggestionsFor } from './plan';
import { sessionState } from './session';

const now = new Date('2026-12-22T09:30:00');
const settings = { ...defaultSettings, basket_rated_g: 18 };
function next(shots: Shot[], drink: DrinkType = 'straight', b: Bean = bean()) {
  const rec = recommend(beanInput(b, bag(), settings, now), userProfile(settings), now);
  return nextShot(rec, shots, suggestionsFor(shots, b, settings), drink, b.roast_class_resolved);
}
const taste = (extraction: number, strength = 0) => ({ extraction, strength, flags: [], tasted_in: 'straight' as const });
const medium = bean({ roast_class_resolved: 'medium', origin_country: 'Brazil', altitude_masl: { min: 1300, max: 1500, defaulted_from_origin: false } });
const plan = { dose_g: 18, yield_g: 36, grind_setting: 1.8, tca_preset: 2, flush_level: 'standard' as const };
const mediumShot = (c: Partial<Shot>) => shot({ plan, yield_g: 36, time_s: 27, grind_setting: 1.8, tca_preset: 2, flush_level: 'standard', ...c });

describe('nextShot', () => {
  it('starts from the recipe on a new bag', () => {
    // 1.5, not the golden 1.55: at 21 days in a 30 °C kitchen this bag has aged.
    expect(next([])).toMatchObject({ plan: { dose_g: 18, yield_g: 45, grind_setting: 1.5, tca_preset: 3, flush_level: 'hot' }, yield_range_g: [43, 47], time_window_s: [29.5, 34.5], after: null });
  });
  it('follows the last suggestion', () => {
    const r = next([mediumShot({ time_s: 22, taste: taste(-1) })], 'straight', medium);
    expect(r.after?.title).toBe('Grind 2 steps finer');
    expect(r.plan).toEqual({ ...plan, grind_setting: 1.6 });
  });
  it('uses the shots in time order, however they are stored', () => {
    const old = mediumShot({ id: 'old', timestamp: '2026-12-19T01:00:00Z', time_s: 22, taste: taste(-1) });
    const recent = mediumShot({ id: 'new', timestamp: '2026-12-20T01:00:00Z', grind_setting: 1.6 });
    expect(next([recent, old], 'straight', medium).after?.kind).toBe('dialed');
  });
  it('aims for the drink\'s own yield', () => {
    expect(next([], 'flat_white', medium).plan.yield_g).toBe(32);
    expect(next([], 'latte').plan).toMatchObject({ yield_g: 39, flush_level: 'hot' }); // a light roast in milk
  });
  it('does not let a flat white shorten the next straight shot', () => {
    const milk = mediumShot({ drink_type: 'flat_white', plan: { ...plan, yield_g: 32 }, yield_g: 32, time_s: 25, taste: taste(0) });
    expect(next([milk], 'flat_white', medium).plan.yield_g).toBe(32);
    expect(next([milk], 'straight', medium).plan.yield_g).toBe(36);
  });
  it('carries a longer ratio over to other drinks', () => {
    const sour = mediumShot({ taste: taste(-1) }); // in time but sour: ratio +0.25
    expect(next([sour], 'straight', medium).plan.yield_g).toBe(40);
    expect(next([sour], 'straight', medium).headline).toBe('Pull a longer shot: stop at 40 g');
    expect(next([sour], 'flat_white', medium).headline).toBe('Pull a longer shot: stop at 36 g');
    expect(next([sour], 'flat_white', medium).plan.yield_g).toBe(36); // 18 x (1.8 + 40/18 - 2) = 36.4
  });
  it('drops a hot flush that only the milk drink asked for', () => {
    const natural = bean({ process_normalised: 'natural', altitude_masl: { min: null, max: null, defaulted_from_origin: false } });
    const start = next([], 'straight', natural).plan;
    const milk = shot({ drink_type: 'latte', plan: { ...start, yield_g: 39, flush_level: 'hot' }, yield_g: 39, flush_level: 'hot', tca_preset: start.tca_preset, grind_setting: start.grind_setting });
    expect(next([milk], 'straight', natural).plan.flush_level).toBe(start.flush_level);
    expect(start.flush_level).not.toBe('hot');
  });
  it('finds the last dialed shot', () => {
    const good = mediumShot({ id: 'good', timestamp: '2026-12-19T01:00:00Z' });
    const bad = mediumShot({ id: 'bad', timestamp: '2026-12-20T01:00:00Z', taste: taste(1) });
    const shots = [bad, good];
    expect(dialedShot(shots, suggestionsFor(shots, medium, settings))?.id).toBe('good');
    expect(dialedShot([bad], suggestionsFor([bad], medium, settings))).toBeNull();
  });
});

describe('sessionState', () => {
  const at = (minutesAgo: number) => new Date(now.getTime() - minutesAgo * 60_000).toISOString();
  const s = (minutesAgo: number, drink_type: DrinkType = 'straight') => ({ timestamp: at(minutesAgo), drink_type });
  const e = (type: AppEvent['type'], minutesAgo: number): AppEvent => ({ id: `${type}${minutesAgo}`, type, at: at(minutesAgo) });

  it('counts warm-up minutes from Machine on until Machine off', () => {
    expect(sessionState([], [e('machine_on', 12)], now).warmupMinutes).toBe(12);
    expect(sessionState([], [e('machine_on', 50), e('machine_off', 5)], now).warmupMinutes).toBeNull();
    expect(sessionState([], [e('machine_on', 60 * 24)], now).warmupMinutes).toBeNull(); // forgotten yesterday
  });
  it('groups shots into a session, ending at a 60 minute gap', () => {
    expect(sessionState([s(4), s(20, 'latte'), s(70), s(200)], [], now)).toMatchObject({ nextShotIndex: 4, milkDrinksBefore: 1, minutesSinceShot: 4, lastWasMilkDrink: false });
    expect(sessionState([s(61)], [], now)).toMatchObject({ nextShotIndex: 1, minutesSinceShot: null });
  });
  it('starts a new session at Machine on', () => {
    expect(sessionState([s(30)], [e('machine_on', 10)], now)).toMatchObject({ nextShotIndex: 1, minutesSinceShot: null });
    expect(sessionState([s(5)], [e('machine_on', 40)], now)).toMatchObject({ nextShotIndex: 2, minutesSinceShot: 5 });
  });
  it('knows when the last drink needed steamed milk', () => {
    expect(sessionState([s(3, 'flat_white')], [], now).lastWasMilkDrink).toBe(true);
    expect(sessionState([s(3, 'iced_latte')], [], now).lastWasMilkDrink).toBe(false);
  });
});
