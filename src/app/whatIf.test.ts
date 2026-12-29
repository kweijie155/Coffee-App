import { describe, expect, it } from 'vitest';
import { defaultRules, type ShotPlan } from '../engine';
import { bag, bean, logData, shot } from '../storage/testData';
import type { AppEvent, Bean, Shot } from '../storage/types';
import { buildLog, learnFor } from './learning';
import { basis, expected } from './whatIf';

const now = new Date('2026-12-20T09:30:00Z');
const plan: ShotPlan = { dose_g: 18, yield_g: 36, grind_setting: 1.8, tca_preset: 2, flush_level: 'standard' };
const medium = bean({ roast_class_resolved: 'medium' });
let n = 0;
const at = (c: Partial<Shot> = {}) => shot({ id: `s${n++}`, yield_g: 36, time_s: 27, first_drip_s: 7, grind_setting: 1.8, grind_rpm: 1000, tca_preset: 2, flush_level: 'standard', session_shot_index: 2, ...c });
const from = (shots: Shot[], c: { when?: Date; events?: AppEvent[]; plan?: ShotPlan; bean?: Bean } = {}) => {
  const b = c.bean ?? medium;
  const log = buildLog(logData({ shots, beans: [b], events: c.events ?? [] }));
  return basis(log, bag(), b, learnFor(log, bag(), b, c.when ?? now), c.plan ?? plan, c.when ?? now);
};

describe('what a shot of this bag would run like', () => {
  it('needs a shot of the bag to start from', () => {
    expect(from([])).toBeNull();
    expect(from([at({ taste: null })])).toBeNull(); // choked
    expect(from([at({ time_s: 75 })])).toBeNull();
  });
  it('starts from the last one that says something about the grind', () => {
    const good = at({ timestamp: '2026-12-20T01:00:00Z' });
    const choked = at({ timestamp: '2026-12-20T02:00:00Z', taste: null });
    expect(from([good, choked])?.shot.id).toBe(good.id);
  });
  it('leaves out another dose and another RPM', () => {
    expect(from([at({ dose_g: 17 })])).toBeNull();
    expect(from([at({ dose_g: 18.3 })])).not.toBeNull();
    expect(from([at({ grind_rpm: 800 })])).toBeNull();
  });
  it('leaves out a shot right after a clean', () => {
    const clean: AppEvent = { id: 'e1', type: 'maintenance', at: '2026-12-20T00:30:00Z', detail: { job: 'backflush_detergent' } };
    expect(from([at()], { events: [clean] })).toBeNull();
  });
  it('knows how the grinder reacts once two shots differ in the grind alone', () => {
    expect(from([at()])).toMatchObject({ sure: false, b: defaultRules.esp.sensitivity_model.b_prior_per_step });
    const two = from([at({ timestamp: '2026-12-20T01:00:00Z' }), at({ timestamp: '2026-12-20T02:00:00Z', grind_setting: 1.6, time_s: 47 })])!;
    expect(two.sure).toBe(true);
    expect(two.b).toBeGreaterThan(0.13);
  });
  it('runs faster at the same setting once the beans are older', () => {
    const shots = [at({ timestamp: '2026-12-12T01:00:00Z' })];
    const today = from(shots, { when: new Date('2026-12-12T02:00:00Z') })!;
    const later = from(shots, { when: new Date('2026-12-24T02:00:00Z') })!;
    const window: [number, number] = [25, 30];
    expect(expected(today, 1.8, 36, window).time_s).toBeCloseTo(27, 1);
    expect(expected(later, 1.8, 36, window).time_s).toBeLessThan(26.5);
  });
});

describe('expected', () => {
  const base = from([at()])!;
  const say = (setting: number, yield_g = 36, window: [number, number] = [25, 30]) => expected(base, setting, yield_g, window);
  it('says roughly how long, and whether that is in the window', () => {
    expect(say(1.8)).toMatchObject({ words: 'roughly 27 s', fits: 'right' });
    expect(say(1.5)).toMatchObject({ words: 'roughly 37 s', fits: 'slow' });
    expect(say(2.1)).toMatchObject({ words: 'roughly 21 s', fits: 'fast' });
  });
  it('says about once the grinder is known', () => {
    expect(expected({ ...base, sure: true }, 1.8, 36, [25, 30]).words).toBe('about 27 s');
  });
  it('judges the number it shows', () => {
    // 30.4 s reads as 30 s, and 30 is the end of the window.
    const s = say(1.68);
    expect(s.time_s).toBeGreaterThan(30);
    expect(s).toMatchObject({ words: 'roughly 30 s', fits: 'right' });
  });
  it('gives no number where the grinder was never tried', () => {
    expect(say(0.5)).toMatchObject({ words: 'over 60 s', fits: 'slow', place: 1 });
    expect(say(5)).toMatchObject({ words: 'under 12 s', fits: 'fast', place: 0 });
  });
  it('has a place on a scale where each step is about as wide as the next', () => {
    const places = [2.0, 1.9, 1.8, 1.7, 1.6].map((v) => say(v).place);
    expect([...places].sort((a, b) => a - b)).toEqual(places);
    const gaps = places.slice(1).map((p, i) => p - places[i]);
    expect(Math.max(...gaps) / Math.min(...gaps)).toBeLessThan(1.3);
    expect(say(1.8).band[0]).toBeGreaterThan(0.4);
    expect(say(1.8).band[1]).toBeLessThan(0.6);
  });
});
