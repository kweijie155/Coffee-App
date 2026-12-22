import { describe, expect, it } from 'vitest';
import { prepareBean } from './bean';
import { filterRecipe } from './filter';

const medium = prepareBean({ roast_class: 'medium', roast_confidence: 0.9, process: 'washed', days_room: 10 });

describe('filterRecipe', () => {
  it('Hoffmann Switch for a medium washed bean, uncalibrated: 9.0 + 5 steps', () => {
    const r = filterRecipe(medium, { recipeId: 'hoffmann_switch' });
    expect(r.grind_setting).toBe(9.5);
    expect(r.water_temp_c).toBe(94);
    expect(r.dose_g).toBe(15);
    expect(r.water_g).toBe(250);
    expect(r.target_total).toBeNull();
    expect(r.uncalibrated).toBe(true);
    expect(r.rule_trace.map((t) => t.rule_id)).toContain('filter_brewer_hario_switch');
  });
  it('offsets from a calibrated filter anchor', () => {
    const r = filterRecipe(medium, { recipeId: 'hoffmann_switch', anchor: 8.6 });
    expect(r.grind_setting).toBe(9.1);
    expect(r.uncalibrated).toBe(false);
  });
  it('caps water at the ceiling', () => {
    const veryLight = prepareBean({ roast_class: 'very_light', roast_confidence: 0.9, process: 'washed' });
    expect(filterRecipe(veryLight, { recipeId: 'hoffmann_switch' }).water_temp_c).toBe(100);
  });
  it('never goes below the floor', () => {
    const dark = prepareBean({ roast_class: 'dark', roast_confidence: 0.9, process: 'experimental' });
    expect(filterRecipe(dark, { recipeId: 'hoffmann_switch' }).water_temp_c).toBe(88);
  });
  it('rejects an unknown recipe', () => {
    expect(() => filterRecipe(medium, { recipeId: 'nope' })).toThrow(/Unknown filter recipe/);
  });
});
