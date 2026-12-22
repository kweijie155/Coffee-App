// Loads the knowledge-bank JSON. Every coffee number the engine uses comes from
// these files (CLAUDE.md). Vite bundles them at build time, so there is one
// source of truth and the app works offline.
import espressoJson from '../../docs/knowledge-bank/data/espresso_rules.json';
import filterJson from '../../docs/knowledge-bank/data/filter_rules.json';
import gearJson from '../../docs/knowledge-bank/data/gear.json';
import type { AnchorContext, AltitudeBand, FlushLevel, RoastClass } from './types';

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
  version: string;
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
  grind_offset_cap_tag: string;
  anchor_context: { tag: string };
  yield_tolerance_g: { value: number; tag: string };
  altitude_bands_masl: Record<AltitudeBand, number[]>;
  min_rest_days: Record<RoastClass, number> & { tag: string };
  tca_mapping: {
    preset_temps_c_nominal: Record<string, number>;
    auto_select_presets: number[];
    flush_levels: Record<string, { extra_s: number }>;
    deg_c_per_extra_s: number;
    rebound_wait_s: number;
    idle_threshold_min: number;
    recent_shot_window_min: number;
    recent_shot_flush: string;
    flush_endpoint_after_idle: string;
    temperature_step_order: string[];
    warmup_warning_below_min: number;
    preset_4_rule: { roast_class_any: string[]; from_state: string; to_state: string; warmup_minutes_ge: number };
    tag: string;
  };
  time_window_model: {
    base_ratio: number;
    base_window_s_at_ratio_2: number[];
    late_flow_g_per_s: number;
    upper_cap_s: number;
    min_width_s: number;
    tag: string;
  };
  aging_model: {
    climate_q10: number;
    climate_reference_temp_c: number;
    grind_drift_start_day: number;
    grind_drift_days_per_step: number;
    grind_drift_cap_steps: number;
    dose_drift_after_day: number;
    dose_drift_g: number;
    tag: string;
  };
  overlap_rules: {
    altitude_grind_multiplier_if_roast_from_label_conf_ge: { threshold: number; multiplier: number };
    process_temp_and_ratio_multiplier: number;
    tag: string;
  };
  dose_rules: { limits_vs_rating_g: number[]; tag: string };
  sensitivity_model: { first_drip_default_s: number; b_prior_per_step: number; tag: string };
  guardrails: { chirp_margin: number; max_grind_change_steps_per_shot: number; tag: string };
  fines_choke_rule: {
    when: { origin_any: string[]; or_decaf: boolean; choked_shots_in_bag_ge: number };
    then: { dose_g: number };
    tag: string;
  };
  feedback_rules: FeedbackRule[];
  feedback_rules_tag: string;
  drink_presets: Record<'flat_white' | 'latte' | 'cappuccino' | 'iced_latte' | 'iced_americano', DrinkPreset> & {
    light_roast_in_milk: {
      applies_to_roast: string[];
      applies_to_drinks: string[];
      ratio_range: number[];
      flush_level: FlushLevel;
      warning: string;
      tag: string;
    };
    tag: string;
  };
  puck_prep_checklist: string[];
  session_gap_min: { value: number; tag: string };
  low_confidence: { roast_confidence_at_or_below: number };
}

export interface DrinkPreset {
  ratio_range: number[];
  milk_g?: number[];
  milk_temp_c?: number[];
  cold_milk_g?: number[];
  cold_water_g?: number[];
  ice_g?: number[];
}

// One ordered next-shot rule. feedback.ts reads these conditions and actions.
export interface FeedbackRule {
  id: string;
  order: number;
  if: Record<string, unknown>;
  then: Record<string, unknown>;
  explain: string;
}

export interface FilterRecipeRule {
  id: string;
  name: string;
  dose_g?: number;
  water_g?: number;
  hot_water_g?: number;
  ice_g?: number;
  target_total?: string;
  steps?: FilterStep[];
  tag: string;
}

export interface FilterStep {
  t: string;
  action: string;
  to_g?: number;
  to_g_range?: number[];
  note?: string;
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
    dial: { min: number; max: number; step_unit: number; recommended_resolution: number };
    rpm: { min: number; max: number };
    default_anchors: {
      espresso_anchor: number;
      filter_anchor: number;
      espresso_anchor_context: AnchorContext;
      tag: string;
    };
    brewer_offsets_steps_from_filter_anchor: Record<string, number | string>;
  };
  storage: { default_if_unknown: number; aircon_default: number };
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
