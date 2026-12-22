import { describe, expect, it } from 'vitest';
import { defaultRules } from './rules';

// Guards against the JSON drifting away from what the engine reads.
describe('defaultRules', () => {
  it('has the numbers milestone 1 moved into the JSON', () => {
    const { esp, fil, gear } = defaultRules;
    const numbers = [
      esp.yield_tolerance_g.value,
      esp.time_window_model.base_ratio,
      esp.aging_model.climate_q10,
      esp.aging_model.climate_reference_temp_c,
      esp.aging_model.grind_drift_start_day,
      esp.aging_model.grind_drift_days_per_step,
      esp.aging_model.grind_drift_cap_steps,
      esp.aging_model.dose_drift_after_day,
      esp.aging_model.dose_drift_g,
      fil.water_temp_modifiers_c.ceiling,
      gear.grinder.dial.step_unit,
      gear.grinder.default_anchors.espresso_anchor_context.effective_age_days,
    ];
    for (const n of numbers) expect(typeof n).toBe('number');
  });

  it('has a baseline, rest days and filter offsets for every roast class', () => {
    const classes = ['very_light', 'light', 'medium_light', 'medium', 'medium_dark', 'dark'] as const;
    for (const c of classes) {
      expect(defaultRules.esp.roast_baselines[c]).toBeDefined();
      expect(typeof defaultRules.esp.min_rest_days[c]).toBe('number');
      expect(typeof defaultRules.fil.water_temp_by_roast_c[c]).toBe('number');
      expect(typeof defaultRules.fil.grind_offsets_steps.roast[c]).toBe('number');
    }
  });

  // TypeScript misses a mistake in a single modifier or brewer offset, so these
  // two tests look at each one.
  it('has numbers in every modifier', () => {
    for (const m of defaultRules.esp.modifiers) {
      for (const key of ['grind_steps', 'temp_c', 'ratio', 'dose_g'] as const) {
        expect(typeof m[key], `${m.id} ${key}`).toBe('number');
      }
    }
  });

  it('has a number for every brewer offset', () => {
    const offsets = Object.entries(defaultRules.gear.grinder.brewer_offsets_steps_from_filter_anchor);
    for (const [key, value] of offsets) {
      if (key === 'tag' || key.endsWith('_note')) continue;
      expect(typeof value, key).toBe('number');
    }
  });

  it('has the Hoffmann Switch recipe', () => {
    expect(defaultRules.fil.recipes.some((r) => r.id === 'hoffmann_switch')).toBe(true);
  });
});
