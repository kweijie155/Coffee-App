import { describe, expect, it } from 'vitest';
import type { Taste } from '../engine';
import { bag, brew, logData, shot } from '../storage/testData';
import type { Brew, Shot } from '../storage/types';
import { buildLog } from './learning';
import { besides, firstChoice, compareTwo } from './compareTwo';

const taste = (extraction: number, strength = 0): Taste => ({ extraction, strength, flags: [], tasted_in: 'straight' });
const at = (day: number) => `2026-12-${day}T01:00:00.000Z`;
const [sour, bitter] = [shot({ id: 'sour', timestamp: at(18), taste: taste(-1), grind_setting: 1.6, time_s: 25 }), shot({ id: 'bitter', timestamp: at(21), taste: taste(1), grind_setting: 1.4 })];
const good = shot({ id: 'good', timestamp: at(19) });

const row = (a: Shot | Brew, b: Shot | Brew, name: string) => compareTwo(a, b).rows.find((r) => r.name === name);
const differs = (a: Shot | Brew, b: Shot | Brew) => Object.fromEntries(compareTwo(a, b).rows.flatMap((r) => (r.by ? [[r.name, r.by]] : [])));

describe('what goes beside it', () => {
  const [old, brewed] = [shot({ id: 'old', bag_id: 'g0', timestamp: at(10) }), brew()];
  const other = shot({ id: 'other', bean_id: 'b2', bag_id: 'g9' });
  const all = [sour, good, bitter, old, other, brewed];
  const log = buildLog(logData({ bags: [bag(), bag({ id: 'g0', status: 'finished' })], shots: [sour, good, bitter, old], brews: [brewed] }));
  const first = (e: Shot, from = all) => firstChoice(e, besides(e, from), log)?.id;

  it('is any other one of that coffee made the same way, its own bag first', () => {
    expect(besides(good, all).map((e) => e.id)).toEqual(['bitter', 'sour', 'old']);
    expect(besides(brewed, all)).toEqual([]);
  });
  it('is the last balanced one of the bag to begin with', () => {
    expect([first(bitter), first(sour)]).toEqual(['good', 'good']);
  });
  it('is the one before when none was balanced, or when this is the balanced one', () => {
    expect(first(bitter, [sour, bitter])).toBe('sour');
    expect(first(good)).toBe('sour');
  });
  it('is the next one for the first of a bag, and none when it is alone', () => {
    expect(first(sour, [sour, bitter])).toBe('bitter');
    expect(first(sour, [sour, brewed])).toBeUndefined();
  });
});

describe('two shots side by side', () => {
  it('has every number of both, and how this one differs', () => {
    expect(row(sour, good, 'Grind')).toMatchObject({ here: '1.60', there: '1.55', by: '0.5 steps coarser' });
    expect(row(sour, good, 'Time')).toMatchObject({ here: '25 s', there: '32 s', by: '7 s shorter' });
    expect(row(sour, good, 'Taste')).toMatchObject({ here: 'A bit sour', there: 'Balanced', by: 'different' });
    expect(row(sour, good, 'In')).toEqual({ name: 'In', icon: 'basket', here: '18 g', there: '18 g', by: null });
    expect(compareTwo(sour, good).rows.map((r) => r.name)).toEqual(['Taste', 'Grind', 'In', 'Out', 'Ratio', 'Time', 'First drip', 'Heat', 'Beans']);
  });
  it('says how much more, less, hotter, cooler, older or fresher', () => {
    expect(differs(shot({ dose_g: 18.5, yield_g: 42, tca_preset: 2, flush_level: 'standard', days_off_roast: 22, first_drip_s: 6 }), shot())).toEqual({
      In: '0.5 g more', Out: '3 g less', Ratio: 'shorter', Heat: 'cooler', Beans: '3 days older', 'First drip': '1.5 s sooner',
    });
    expect(differs(shot({ days_off_roast: 18 }), shot())).toEqual({ Beans: '1 day fresher' });
  });
  it('has what is rarely different only when it is', () => {
    expect(differs(shot({ grind_rpm: 900, feed_method: 'dump', basket_id: 'imsd', frozen: true, bean_state: 'frozen' }), shot({ grind_rpm: 1000 }))).toMatchObject({ 'Grinder speed': '100 RPM slower', 'Beans go in': 'different', Freezer: 'different' });
  });
  it('leaves out what one of them doesn\'t know', () => {
    expect(compareTwo(shot({ first_drip_s: null }), shot()).rows.map((r) => r.name)).not.toContain('First drip');
    expect(differs(shot({ grind_rpm: 900 }), shot())).toEqual({});
  });
});

describe('what the taste can be put down to', () => {
  const says = (a: Shot | Brew, b: Shot | Brew) => compareTwo(a, b).says;
  it('is the one thing that changed', () => {
    expect(says(sour, good)).toBe('Only the grind changed, so that\'s the likely reason for the taste.');
    expect(says(shot({ tca_preset: 2 }), shot({ taste: taste(1) }))).toBe('Only the heat changed, so that\'s the likely reason for the taste.');
  });
  it('is none of them when more than one did', () => {
    expect(says(shot({ grind_setting: 1.4, yield_g: 40, taste: taste(-1) }), good)).toBe('The grind and the yield changed, so the taste can\'t be put down to one of them.');
    expect(says(shot({ grind_setting: 1.4, dose_g: 17, yield_g: 40, taste: taste(-1) }), good)).toBe('The grind, the dose and the yield changed, so the taste can\'t be put down to one of them.');
  });
  it('is the puck or the beans when nothing changed', () => {
    expect(says(shot({ taste: taste(1) }), good)).toBe('The same settings, so the difference comes from the puck or the beans.');
    expect(says(shot({ dose_g: 18.2, yield_g: 46 }), good)).toBe('The same settings, and the same taste.'); // within what counts as the same
    expect(says(brew({ taste: taste(1) }), brew())).toBe('The same settings, so the difference comes from the pour or the beans.');
  });
  it('counts beans that got a good deal older', () => {
    expect(says(shot({ days_off_roast: 25, taste: taste(-1) }), good)).toBe('Only the age of the beans changed, so that\'s the likely reason for the taste.');
  });
  it('says when it tastes the same all the same', () => {
    expect(says(shot({ grind_setting: 1.4, yield_g: 40 }), good)).toBe('The grind and the yield changed, and it tastes the same.');
  });
  it('says nothing about the taste of a shot that choked', () => {
    expect(says(shot({ grind_setting: 1.1, taste: null }), good)).toBe('Only the grind changed.');
  });
});

describe('two brews side by side', () => {
  it('has the numbers of a filter brew', () => {
    const before = brew();
    const { rows, says } = compareTwo(brew({ water_temp_c: 94, total_time_s: 210, taste: taste(-1) }), before);
    expect(rows.map((r) => r.name)).toEqual(['Taste', 'Grind', 'Coffee', 'Water', 'Ratio', 'Temperature', 'Time', 'Drained', 'Recipe', 'Beans']);
    expect(rows.find((r) => r.name === 'Temperature')).toMatchObject({ here: '94 °C', there: '96 °C', by: '2 °C cooler' });
    expect(rows.find((r) => r.name === 'Time')).toMatchObject({ here: '3:30', there: '3:45', by: '15 s shorter' });
    expect(says).toBe('Only the temperature changed, so that\'s the likely reason for the taste.');
  });
  it('counts another recipe, another paper and another way to pour', () => {
    expect(compareTwo(brew({ filter_paper: 'cafec_t90', taste: taste(1) }), brew()).says).toBe('Only the paper changed, so that\'s the likely reason for the taste.');
    const { says } = compareTwo(brew({ recipe_id: 'kasuya_switch_hybrid', plan: { ...brew().plan, technique: 'water_first' }, taste: taste(1) }), brew());
    expect(says).toBe('The recipe and the method changed, so the taste can\'t be put down to one of them.');
  });
  it('leaves out a time that one of them doesn\'t have', () => {
    expect(compareTwo(brew({ total_time_s: null }), brew()).rows.map((r) => r.name)).not.toContain('Time');
  });
});
