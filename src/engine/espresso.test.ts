import { describe, expect, it } from 'vitest';
import { prepareBean } from './bean';
import { espresso } from './espresso';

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
