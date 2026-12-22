import { defaultRules, type Rules } from './rules';
import type { AltitudeBand, BeanInput, PreparedBean } from './types';

export function altitudeBand(
  min: number | null | undefined,
  max: number | null | undefined,
  rules: Rules = defaultRules,
): AltitudeBand | null {
  const vals = [min, max].filter((v): v is number => v != null);
  if (vals.length === 0) return null;
  // Whole metres, so a midpoint such as 1800.5 can't fall in the gap between
  // the medium band (ends 1800) and the high band (starts 1801).
  const mid = Math.floor(vals.reduce((a, b) => a + b, 0) / vals.length);
  for (const [band, range] of Object.entries(rules.esp.altitude_bands_masl)) {
    if (!Array.isArray(range)) continue; // skips the "tag" entry
    const [lo, hi] = range;
    if (lo <= mid && mid <= hi) return band as AltitudeBand;
  }
  return null;
}

// How much faster beans age than at the reference temperature (Q10 model).
export function climateFactor(storageTempC: number, rules: Rules = defaultRules): number {
  const a = rules.esp.aging_model;
  return a.climate_q10 ** ((storageTempC - a.climate_reference_temp_c) / 10);
}

// Room-temperature days scaled by the storage climate; frozen days count zero.
export function effectiveAge(bean: BeanInput, rules: Rules = defaultRules): number {
  const roomDays = bean.days_room ?? bean.days_off_roast ?? 0;
  const temp = bean.storage_temp_c ?? rules.gear.storage.default_if_unknown;
  return roomDays * climateFactor(temp, rules);
}

// Grind steps to go finer as a bag ages (0 while fresh, negative later).
export function agingGrindDrift(effectiveAgeDays: number, rules: Rules = defaultRules): number {
  const a = rules.esp.aging_model;
  if (effectiveAgeDays <= a.grind_drift_start_day) return 0;
  return Math.max(
    a.grind_drift_cap_steps,
    -(effectiveAgeDays - a.grind_drift_start_day) / a.grind_drift_days_per_step,
  );
}

// Fill in the derived fields the engine needs. Mirrors prepare() in the reference.
export function prepareBean(input: BeanInput, rules: Rules = defaultRules): PreparedBean {
  return {
    ...input,
    species: input.species ?? ['arabica'],
    altitude_band: altitudeBand(input.altitude_min, input.altitude_max, rules),
    effective_age_days: effectiveAge(input, rules),
  };
}
