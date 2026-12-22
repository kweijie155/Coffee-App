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
  it('caps the grind offset at 5 steps', () => {
    const dark = prepareBean({ roast_class: 'dark', roast_confidence: 0.5, process: 'experimental', altitude_min: 600, frozen: true, species: ['robusta'], days_room: 5 });
    expect(espresso(dark).grind_offset_steps).toBe(5);
  });
  it('refuses fast-flow mode for a medium roast', () => {
    const medium = prepareBean({ roast_class: 'medium', roast_confidence: 0.9, days_room: 10 });
    expect(() => espresso(medium, { mode: 'fast_flow' })).toThrow(/light/);
  });
  it('writes the flush instruction from the JSON', () => {
    expect(espresso(light).flush_instruction).toBe('flush until the stream runs steady, then 0 s more, wait 30 s');
  });
});
