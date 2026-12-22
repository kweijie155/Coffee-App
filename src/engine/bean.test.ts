import { describe, expect, it } from 'vitest';
import { agingGrindDrift, altitudeBand, climateFactor, effectiveAge, prepareBean } from './bean';

describe('altitudeBand', () => {
  it('uses the midpoint of the range', () => {
    expect(altitudeBand(1950, 2200)).toBe('high');
    expect(altitudeBand(900, 1100)).toBe('low');
    expect(altitudeBand(1600, 1900)).toBe('medium');
  });
  it('accepts a single number', () => {
    expect(altitudeBand(2000, null)).toBe('high');
  });
  it('returns null with no altitude', () => {
    expect(altitudeBand(null, undefined)).toBeNull();
  });
  it('never falls in the gap between bands', () => {
    expect(altitudeBand(1800, 1801)).toBe('medium'); // midpoint 1800.5
    expect(altitudeBand(1199, 1200)).toBe('low'); // midpoint 1199.5
  });
});

describe('aging', () => {
  it('climate factor is 1 at the reference temperature and 1.5 ten degrees above', () => {
    expect(climateFactor(21)).toBeCloseTo(1);
    expect(climateFactor(31)).toBeCloseTo(1.5);
  });
  it('effective age scales room days by the climate factor', () => {
    expect(effectiveAge({ roast_class: 'light', roast_confidence: 0.9, days_room: 10, storage_temp_c: 21 })).toBeCloseTo(10);
  });
  it('frozen days do not count: days_room wins over days_off_roast', () => {
    const age = effectiveAge({ roast_class: 'light', roast_confidence: 0.9, days_off_roast: 30, days_room: 12, storage_temp_c: 21 });
    expect(age).toBeCloseTo(12);
  });
  it('uses the default storage temperature when unknown', () => {
    expect(effectiveAge({ roast_class: 'light', roast_confidence: 0.9, days_room: 10 })).toBeCloseTo(10 * climateFactor(30));
  });
  it('treats 0 °C as a real storage temperature, not as unknown', () => {
    const age = effectiveAge({ roast_class: 'light', roast_confidence: 0.9, days_room: 10, storage_temp_c: 0 });
    expect(age).toBeCloseTo(10 * climateFactor(0));
    expect(age).toBeLessThan(10);
  });
  it('falls back to days_off_roast when days_room is null', () => {
    expect(effectiveAge({ roast_class: 'light', roast_confidence: 0.9, days_room: null, days_off_roast: 30, storage_temp_c: 21 })).toBeCloseTo(30);
  });
  it('grind drifts finer only after day 21, capped at 4 steps', () => {
    expect(agingGrindDrift(21)).toBe(0);
    expect(agingGrindDrift(35)).toBeCloseTo(-1);
    expect(agingGrindDrift(500)).toBe(-4);
  });
});

describe('prepareBean', () => {
  it('defaults species to arabica and fills band and age', () => {
    const b = prepareBean({ roast_class: 'medium', roast_confidence: 0.9, altitude_min: 900, altitude_max: 1100, days_room: 9, storage_temp_c: 30 });
    expect(b.species).toEqual(['arabica']);
    expect(b.altitude_band).toBe('low');
    expect(b.effective_age_days).toBeCloseTo(13.0, 1);
  });
});
