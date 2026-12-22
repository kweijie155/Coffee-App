import { describe, expect, it } from 'vitest';
import { prepareBean } from './bean';
import { espresso, predictedSetting } from './espresso';
import { describeEffect } from './recommend';
import { defaultRules } from './rules';
import type { EspressoRecipe, Learned } from './types';

const light = prepareBean({ roast_class: 'light', roast_confidence: 0.9, process: 'washed', altitude_min: 1950, altitude_max: 2200, days_off_roast: 13, days_room: 13, storage_temp_c: 30 });

describe('espresso', () => {
  it('is uncalibrated without an anchor, and uses the default 1.8', () => {
    const r = espresso(light, { basketRatedG: 18 });
    expect(r.uncalibrated).toBe(true);
    expect(r.grind_setting).toBe(1.55);
  });
  it('offsets from a calibrated anchor', () => {
    const r = espresso(light, { anchor: 2.0, basketRatedG: 18 });
    expect(r.uncalibrated).toBe(false);
    expect(r.grind_setting).toBe(1.75);
  });
  it('measures the offset from the bag the anchor was dialed on', () => {
    const anchorContext = { roast_class: 'light' as const, process: 'washed', altitude_band: 'high' as const, decaf: false, species: ['arabica'], frozen: true, effective_age_days: 10, roast_confidence: 0.9 };
    expect(espresso(light, { anchor: 2.0, anchorContext }).grind_setting).toBe(1.8);
    const frozen = prepareBean({ roast_class: 'light', roast_confidence: 0.9, process: 'washed', altitude_min: 1950, frozen: true, days_room: 5 });
    expect(espresso(frozen, { anchor: 2.0, anchorContext }).grind_setting).toBe(2.0); // frozen cancels
    expect(espresso(light, { anchor: 2.0, anchorContext, mode: 'fast_flow' }).grind_setting).toBe(2.6);
  });
  it('ignores a leftover anchor context when there is no anchor', () => {
    const anchorContext = { roast_class: 'dark' as const, process: 'natural', altitude_band: 'low' as const, decaf: false, species: ['arabica'], frozen: false, effective_age_days: 10, roast_confidence: 0.9 };
    expect(espresso(light, { anchor: null, anchorContext }).grind_setting).toBe(espresso(light).grind_setting);
  });
  it('asks for the coin test when the basket is unknown', () => {
    const r = espresso(light);
    expect(r.dose_g).toBe(18);
    expect(r.dose_note).toBe('basket rating unknown: run the coin test first');
  });
  it('doses to a smaller basket', () => {
    const r = espresso(light, { basketRatedG: 16 });
    expect(r.dose_g).toBe(16);
    expect(r.yield_g).toBe(40);
  });
  it('warns when the bag is too fresh to rest', () => {
    const fresh = prepareBean({ roast_class: 'light', roast_confidence: 0.9, process: 'washed', days_off_roast: 4, days_room: 4, storage_temp_c: 25 });
    expect(espresso(fresh).rest_warning).toBe('4 days off roast; minimum 7 for this roast as espresso');
  });
  it('says "1 day", not "1 days"', () => {
    const dayOld = prepareBean({ roast_class: 'light', roast_confidence: 0.9, process: 'washed', days_off_roast: 1, days_room: 1, storage_temp_c: 25 });
    expect(espresso(dayOld).rest_warning).toBe('1 day off roast; minimum 7 for this roast as espresso');
  });
  it('rest warning leaves out days in the freezer', () => {
    // Roasted 31 days ago, frozen after 1 day: it has only rested for 1.
    const early = prepareBean({ roast_class: 'light', roast_confidence: 0.9, process: 'washed', days_off_roast: 31, days_room: 1, frozen: true });
    expect(espresso(early).rest_warning).toBe('1 day of rest, not counting the freezer; minimum 7 for this roast as espresso');
    const rested = prepareBean({ roast_class: 'light', roast_confidence: 0.9, process: 'washed', days_off_roast: 31, days_room: 7, frozen: true });
    expect(espresso(rested).rest_warning).toBeNull();
  });
  it('does not warn at exactly the minimum rest', () => {
    const rested = prepareBean({ roast_class: 'light', roast_confidence: 0.9, process: 'washed', days_off_roast: 7, days_room: 7, storage_temp_c: 25 });
    expect(espresso(rested).rest_warning).toBeNull();
  });
  it('caps the grind offset at 5 steps', () => {
    const dark = prepareBean({ roast_class: 'dark', roast_confidence: 0.5, process: 'experimental', altitude_min: 600, frozen: true, species: ['robusta'], days_room: 5 });
    expect(espresso(dark).grind_offset_steps).toBe(5);
  });
  it('caps the grind offset at 5 steps finer too', () => {
    const veryLight = prepareBean({ roast_class: 'very_light', roast_confidence: 0.5, altitude_min: 2000, days_room: 60, storage_temp_c: 30 });
    expect(espresso(veryLight).grind_offset_steps).toBe(-5);
  });
  it('refuses fast-flow mode for a medium roast', () => {
    const medium = prepareBean({ roast_class: 'medium', roast_confidence: 0.9, days_room: 10 });
    expect(() => espresso(medium, { mode: 'fast_flow' })).toThrow(/light/);
  });
  it('writes the flush instruction from the JSON', () => {
    expect(espresso(light).flush_s).toBe(0);
    expect(espresso(light).flush_instruction).toBe('flush until the stream runs steady, nothing extra, then wait 30 s');
    const medium = prepareBean({ roast_class: 'medium', roast_confidence: 0.9, days_room: 10 });
    expect(espresso(medium).flush_instruction).toBe('flush until the stream runs steady, then 3 s more, then wait 30 s');
  });
  it('gives the dose to one decimal', () => {
    const decaf = prepareBean({ roast_class: 'medium', roast_confidence: 0.9, decaf: true, days_room: 10 });
    expect(espresso(decaf, { basketRatedG: 18.1 }).dose_g).toBe(18.6);
  });
  it('never goes finer than the chirp point plus its margin', () => {
    const r = espresso(light, { anchor: 1.4, chirpPoint: 1.02 });
    expect(r.grind_setting).toBe(1.35); // 1.15 wanted; 1.32 is the limit, rounded up to the dial
    expect(r.rule_trace.map((t) => t.rule_id)).toContain('finest_setting');
    expect(espresso(light, { anchor: 1.4 }).grind_setting).toBe(1.15);
  });
  it('traces the grind cap only when it applies', () => {
    const veryLight = prepareBean({ roast_class: 'very_light', roast_confidence: 0.5, altitude_min: 2000, days_room: 60, storage_temp_c: 30 });
    const cap = espresso(veryLight).rule_trace.find((t) => t.rule_id === 'grind_offset_cap');
    expect(cap?.effect.grind_steps).toBeGreaterThan(0);
    expect(espresso(light).rule_trace.map((t) => t.rule_id)).not.toContain('grind_offset_cap');
  });
  it('has trace effects that add up to the grind offset', () => {
    for (const bean of [light, prepareBean({ roast_class: 'dark', roast_confidence: 0.5, process: 'experimental', altitude_min: 600, frozen: true, species: ['robusta'], days_room: 5 })]) {
      const r = espresso(bean);
      const sum = r.rule_trace.reduce((n, t) => n + (t.effect.grind_steps ?? 0), 0);
      expect(sum).toBeCloseTo(r.grind_offset_steps);
    }
  });
});

describe('what the shots taught', () => {
  const bean = prepareBean({ roast_class: 'medium', roast_confidence: 0.9, process: 'washed', altitude_min: 1400, days_off_roast: 10, days_room: 10, storage_temp_c: 21 });
  const context = defaultRules.gear.grinder.default_anchors.espresso_anchor_context;
  const plain = espresso(bean, { anchor: 2.2, anchorContext: context, basketRatedG: 18 });
  const with_ = (learned: Learned) => espresso(bean, { anchor: 2.2, anchorContext: context, basketRatedG: 18, learned });
  const entry = (r: EspressoRecipe, id: string) => r.rule_trace.find((t) => t.rule_id === id);

  it('changes nothing when nothing was learned', () => {
    expect(with_({})).toEqual(plain);
    expect(plain.grind_setting).toBe(2.2);
  });
  it('adds the learned offset on top of the anchor', () => {
    const r = with_({ grind_offset: { source: 'dialed_offset', steps: -1.5, from: 'from 2 balanced shots of this bag' } });
    expect(r.grind_setting).toBe(2.05);
    expect(entry(r, 'dialed_offset')).toEqual({ rule_id: 'dialed_offset', tag: 'learned: from 2 balanced shots of this bag', effect: { grind_steps: -1.5 } });
  });
  it('still keeps the limits: the chirp point and the end of the dial', () => {
    const steps = (n: number) => ({ grind_offset: { source: 'similar_coffee' as const, steps: n, from: 'x' } });
    expect(espresso(bean, { anchor: 2.2, anchorContext: context, chirpPoint: 1.7, learned: steps(-9) }).grind_setting).toBe(2);
    expect(espresso(bean, { anchor: 15.9, anchorContext: context, learned: steps(9) }).grind_setting).toBe(16);
  });
  it('replaces the usual ratio with the preferred one, and moves the time window with the yield', () => {
    const r = with_({ ratio: { value: 2.2, from: 'x' } });
    expect(r).toMatchObject({ ratio: 2.2, yield_g: 40, time_window_s: [27, 32] });
    expect(entry(r, 'preferred_ratio')?.effect).toEqual({ ratio: 0.2 });
  });
  it('moves the time window to the bag\'s balanced shots', () => {
    const r = with_({ window_shift: { seconds: 3.5, from: 'x' } });
    expect(r.time_window_s).toEqual([28.5, 33.5]);
    expect(entry(r, 'window_centre')?.effect).toEqual({ time_window_s: [28.5, 33.5] });
  });
  it('explains the learned sensitivity and aging in plain words', () => {
    const r = with_({ sensitivity: { b: Math.log(1.2), from: 'x' }, aging: { steps_per_day: -0.12, from: 'x' } });
    expect(describeEffect(entry(r, 'sensitivity_model')!)).toBe('one grind step changes the flow time by about 20%');
    expect(describeEffect(entry(r, 'learned_aging')!)).toBe('1.2 steps finer for every 10 days of age');
    expect(r.grind_setting).toBe(plain.grind_setting);
  });
  it('predicts from the bag the anchor was set on', () => {
    // A natural goes 1 step coarser, unless the anchor bag was natural too.
    const natural = { ...bean, process: 'natural' as const };
    expect(predictedSetting(natural, { setting: 2.2, context })).toBeCloseTo(2.3, 10);
    expect(predictedSetting(natural, { setting: 2.2, context: { ...context, process: 'natural' } })).toBeCloseTo(2.2, 10);
    expect(predictedSetting(bean, null)).toBeCloseTo(1.8, 10);
  });
});
