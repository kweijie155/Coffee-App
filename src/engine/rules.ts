// Loads the knowledge-bank JSON. Every coffee number the engine uses comes from
// these files (CLAUDE.md). Vite bundles them at build time, so there is one
// source of truth and the app works offline.
import espressoJson from '../../docs/knowledge-bank/data/espresso_rules.json';
import filterJson from '../../docs/knowledge-bank/data/filter_rules.json';
import gearJson from '../../docs/knowledge-bank/data/gear.json';
import type { AnchorContext, AltitudeBand, RoastClass } from './types';

export interface ModifierWhen {
  process?: string;
  altitude_band?: AltitudeBand;
  decaf?: boolean;
  frozen?: boolean;
  species_includes?: string[];
}

export interface Modifier {
  id: string;
  when: ModifierWhen;
  grind_steps: number;
  temp_c: number;
  ratio: number;
  dose_g: number;
  tag: string;
}

export interface RoastBaseline {
  ratio: number;
  ratio_range: number[];
  time_s: number[];
  temp_c: number;
  grind_steps: number;
  tag: string;
}

// Only the parts of espresso_rules.json the engine reads. The JSON has more.
export interface EspressoRules {
  default_recipe: { dose_g: number; ratio: number };
  roast_baselines: Record<RoastClass, RoastBaseline>;
  fast_flow_mode: {
    applies_to: RoastClass[];
    ratio_range: number[];
    time_s: number[];
    grind_steps_from_anchor: number;
    tag: string;
  };
  modifiers: Modifier[];
  grind_offset_cap_steps: number;
  anchor_context: { tag: string };
  yield_tolerance_g: { value: number; tag: string };
  altitude_bands_masl: Record<AltitudeBand, number[]>;
  min_rest_days: Record<RoastClass, number>;
  tca_mapping: {
    preset_temps_c_nominal: Record<string, number>;
    auto_select_presets: number[];
    flush_levels: Record<string, { extra_s: number }>;
    deg_c_per_extra_s: number;
    rebound_wait_s: number;
  };
  time_window_model: {
    base_ratio: number;
    base_window_s_at_ratio_2: number[];
    late_flow_g_per_s: number;
    upper_cap_s: number;
  };
  aging_model: {
    climate_q10: number;
    climate_reference_temp_c: number;
    grind_drift_start_day: number;
    grind_drift_days_per_step: number;
    grind_drift_cap_steps: number;
    dose_drift_after_day: number;
    dose_drift_g: number;
  };
  overlap_rules: {
    altitude_grind_multiplier_if_roast_from_label_conf_ge: { threshold: number; multiplier: number };
    process_temp_and_ratio_multiplier: number;
  };
  dose_rules: { limits_vs_rating_g: number[] };
}

export interface FilterRecipeRule {
  id: string;
  name: string;
  dose_g?: number;
  water_g?: number;
  hot_water_g?: number;
  ice_g?: number;
  target_total?: string;
  tag: string;
}

export interface FilterRules {
  water_temp_by_roast_c: Record<RoastClass, number> & { tag: string };
  water_temp_modifiers_c: {
    natural: number;
    experimental: number;
    decaf: number;
    floor: number;
    ceiling: number;
    tag: string;
  };
  grind_offsets_steps: {
    roast: Record<RoastClass, number>;
    process: Record<string, number>;
    altitude_band: Record<AltitudeBand, number>;
    tag: string;
  };
  rpm: { default: number; tag: string };
  recipes: FilterRecipeRule[];
}

export interface GearRules {
  grinder: {
    dial: { step_unit: number; recommended_resolution: number };
    default_anchors: {
      espresso_anchor: number;
      filter_anchor: number;
      espresso_anchor_context: AnchorContext;
      tag: string;
    };
    brewer_offsets_steps_from_filter_anchor: Record<string, number | string>;
  };
  storage: { default_if_unknown: number };
}

export interface Rules {
  esp: EspressoRules;
  fil: FilterRules;
  gear: GearRules;
}

// A plain "as" (not "as unknown as") makes TypeScript compare each JSON file
// with its interface, so most renamed keys, and most numbers that became
// strings, are type errors. That is also why ranges are number[]: JSON arrays
// have no fixed length.
// It misses a mistake in one entry of a list (one modifier, one filter recipe,
// one end of a range) and in the brewer offsets, which may also hold text.
// rules.test.ts checks every modifier and brewer offset. Filter recipes and
// ranges have no such check yet.
export const defaultRules: Rules = {
  esp: espressoJson as EspressoRules,
  fil: filterJson as FilterRules,
  gear: gearJson as GearRules,
};
