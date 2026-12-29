// Loads the knowledge-bank JSON. Every coffee number the engine uses comes from
// these files (CLAUDE.md). Vite bundles them at build time, so there is one
// source of truth and the app works offline.
import conversionJson from '../../docs/knowledge-bank/data/conversion.json';
import espressoJson from '../../docs/knowledge-bank/data/espresso_rules.json';
import filterJson from '../../docs/knowledge-bank/data/filter_rules.json';
import gearJson from '../../docs/knowledge-bank/data/gear.json';
import libraryJson from '../../docs/knowledge-bank/data/recipe_library.json';
import maintenanceJson from '../../docs/knowledge-bank/data/maintenance.json';
import tastingJson from '../../docs/knowledge-bank/data/tasting.json';
import type { AnchorContext, AltitudeBand, FlushLevel, FoundRecipe, Process, RoastClass } from './types';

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
  anchor_context: { fields: string[]; tag: string };
  yield_tolerance_g: { value: number; tag: string };
  stop_early_g: { value: number; tag: string };
  altitude_bands_masl: Record<AltitudeBand, number[]>;
  min_rest_days: Record<RoastClass, number> & { tag: string };
  peak_days: Record<RoastClass, number[]> & { tag: string }; // the first and the last
  supply: { pace_days: number; min_days_used: number; low_cups: number; tag: string };
  insights: { min_bags: number; min_sessions: number; same_time_s: number; min_pairs: number; min_shots: number; tag: string };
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
    learned_min_shots: number;
    learned_min_span_days: number;
    tag: string;
  };
  overlap_rules: {
    altitude_grind_multiplier_if_roast_from_label_conf_ge: { threshold: number; multiplier: number };
    process_temp_and_ratio_multiplier: number;
    tag: string;
  };
  dose_rules: { limits_vs_rating_g: number[]; tag: string };
  sensitivity_model: {
    first_drip_default_s: number;
    b_prior_per_step: number;
    shrink_n: number;
    pair_min_steps: number;
    b_limits_per_step: number[];
    tag: string;
  };
  guardrails: {
    chirp_margin: number;
    max_grind_change_steps_per_shot: number;
    no_learning_after_change_of: string[];
    no_sensitivity_update_if_time_s_outside: number[];
    repeatability_max_gap_s: number;
    first_shot_of_session_weight: number;
    milk_or_iced_taste_weight: number;
    post_maintenance_shots_excluded: number;
    tag: string;
  };
  same_inputs: { dose_g: number; yield_g: number; max_days_apart: number; tag: string };
  learning: {
    re_anchor_on: string[];
    dialed_offset: { tag: string };
    window_centre: { max_shift_s: number; tag: string };
    similar_coffee: { must_match: string[]; rank_by: string[]; tag: string };
    preferred_ratio: { last_shots: number; min_shots: number; drink_type: string; tag: string };
  };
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
    dark_roast_in_drinks: { applies_to_roast: string[]; tag: string };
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
  foam?: string;
}

// One ordered next-shot or next-brew rule. feedback.ts reads the espresso
// conditions and actions, brewFeedback.ts the filter ones.
export interface FeedbackRule {
  id: string;
  order: number;
  if: Record<string, unknown>;
  then: Record<string, unknown>;
  explain: string;
  explain_next?: string[]; // why, for each step of next_if_still
  // Filter rules only. The espresso rules use the file's feedback_rules_tag.
  tag?: string;
}

export interface FilterRecipeRule {
  id: string;
  name: string;
  brewer?: string;
  dose_g?: number;
  water_g?: number;
  hot_water_g?: number;
  ice_g?: number;
  target_total?: string;
  drawdown_s?: number[];
  prepare?: Prepare;
  steps?: FilterStep[];
  // Only in a recipe from elsewhere (convert.ts).
  found?: {
    temp_c: number | null; // their water; null leaves it to the roast level
    offset_as: string; // how coarse its way of brewing is, as a name in brewer_offsets_steps_from_filter_anchor
    on_dial: number | null; // their grinder setting on this dial, for the default anchor
    method: string; // 'theirs', or the recipe of this file whose steps stand in
    kind: 'cone' | 'switch' | 'other'; // valve open all the time, valve closed, or a brewer whose way the Switch can't follow
    asked_g: number; // their water, before it was made to fit
  };
  tag: string;
}

export interface Prepare {
  text: string;
  check: string; // the same, in short, for the timer
  tag: string;
}

export interface FilterStep {
  t: string;
  at_s?: number; // for the brew timer; not every recipe has it
  action: string;
  say?: string; // the action in plain words, with {g} for its water
  valve?: 'closed' | 'open'; // from this step on
  with_valve?: boolean; // moves along when the valve stays closed for longer
  to_g?: number;
  to_g_range?: number[];
  note?: string;
}

// A way of brewing that a feedback rule can ask for. One that stays is used for
// every next brew too, so it says what the brew timer shows instead.
export interface Technique {
  title: string;
  steps: string[];
  stays?: boolean;
  needs_closed_valve?: boolean; // only for a recipe that starts with the valve closed
  timer?: { prepare: string; check: string; ready: string; button: string; first_step: string; tag: string };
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
  pouring: { bloom_s: number[]; default_pour_rate_g_per_s: number[] };
  papers: { relative_total_time_vs_hario_tabbed: Record<string, number>; tag: string };
  feedback_rules: FeedbackRule[];
  feedback_rules_tag: string;
  techniques: Record<string, Technique>;
  repeat_before_change: { title: string; explain: string; recent_cups: number; tag: string };
  back_to_balanced: { explain: string; tag: string };
  steep_change: { longest_s: number; tag: string };
  ratio_change: { moves: string; dose_step_g: number; ratio_limits: number[]; tag: string };
  drawdown_from_time: { tag: string };
  grind_step_defaults: { large_miss_threshold_s: number; tag: string };
  halfway: { min_change: { grind_steps: number; temp_c: number; steep_s: number }; explain: string; tag: string };
  small_miss: { dose_g: number; water_g: number; tag: string };
  learning: { anchor_per: string[]; re_anchor_on: string[]; tag: string; same_coffee: { tag: string }; other_paper: { tag: string } };
}

// One grinder on the size chart that says which settings suit a V60.
export interface GrinderChart {
  name: string;
  names: string[]; // how to recognise it, in lower case
  v60: number[]; // its finest and its coarsest V60 setting
  unit?: string;
  dotted?: number[]; // what each part of a setting like 2.2.0 is worth
  units?: { rotation?: number; number?: number; click?: number };
  source: string;
}

// How a recipe from elsewhere is carried over (convert.ts).
export interface ConversionRules {
  filter_grind: { place_limits: number[]; chart_share: number; tag: string };
  grinders: GrinderChart[];
  other_grinders: string[]; // close in name to one of them, but with another dial
  grind_words: { words: string[]; offset_as: string }[];
  grind_words_tag: string;
  brewers: { kind: 'switch' | 'other' | 'cone'; names: string[]; without_pours: string }[];
  valve_open: { prepare: Prepare; prepare_for_later: Prepare; max_water_g: number; large_from_g: number; large_offset_as: string; offset_as: string; drain_s: number[]; tag: string };
  valve_closed: { max_water_g: number; offset_as: string; tag: string };
  rounding: { dose_g: number; water_g: number };
  total_time: { tolerance_s: number; tag: string };
  plausible: Record<'espresso' | 'filter', { dose_g: number[]; ratio: number[]; time_s: number[] }> & { temp_c: number[]; first_step_by_s: number };
  espresso: { tag: string };
}

export interface GearRules {
  grinder: {
    name: string;
    published_settings: { v60_chart: { range: number[] } };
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
  filter_brewer: { id: string; name: string; size: string; material: string; paper: string };
  machine: { name: string; pump_sound: { strokes_per_s: number; tag: string }; brew_pressure_bar: { value: number }; baskets: { coin_test: { doses_g: number[]; step_g: number; coin_mm: number; tag: string } } };
  storage: { default_if_unknown: number; aircon_default: number; valid_range_c: number[] };
}

export interface TasteWord {
  value: number;
  label: string;
}

export interface TastingRules {
  extraction: TasteWord[];
  strength: TasteWord[];
  flags: Record<string, string>;
  flag_notes: Record<string, { text: string; tag: string }>;
  serve: { temp_c: number[] };
  help_table: { label: string; when: string; feel: string; means: string; tag: string }[];
  reference_cups: { minutes: number; repeat_every_months: number[]; cups: { id: string; label: string; recipe: string }[]; tag: string };
  shot_ladder: { minutes: number; ratios: number[]; tag: string };
  strength_ladder: { water_g: number; tag: string };
  reliability_check: { max_grind_change_steps: number; tag: string };
}

// How a recipe of the library is made, and what it is good for.
export type Way = 'short' | 'classic' | 'longer' | 'long' | 'fast' | 'steep_first' | 'steep_later' | 'one_pour' | 'two_pours' | 'small_pours';
export type Good = 'sweet' | 'bright' | 'body' | 'clean' | 'quick' | 'milk' | 'two';

// A published recipe that comes with the app. A field that is missing was not given.
export interface LibraryRecipe extends Partial<Pick<FoundRecipe, 'dose_g' | 'out_g' | 'ratio' | 'temp_c' | 'gear' | 'grinder' | 'grind' | 'notes'>> {
  id: string;
  kind: FoundRecipe['kind'];
  by: string;
  name: string; // tells it from the others by the same person
  about?: string; // who or where they are
  url: string;
  time_s?: number[];
  steps?: { at_s: number; to_g?: number; say: string; valve?: 'open' | 'closed' }[];
  way: Way;
  good: Good[];
  roasts: RoastClass[];
  processes?: Process[]; // missing: any
  origins?: string[];
  roasters?: string[]; // whose coffee it is for, as K may have written the name
  coffees?: string[];
  tag: string;
}

export interface LibraryRules {
  suits_tag: string;
  match_order: string[];
  match_tag: string;
  recipes: LibraryRecipe[];
}

// maintenance.json: what the machine, the grinder and the water need, and how often.
export interface UpkeepJob {
  id: string;
  name: string;
  on: 'machine' | 'grinder' | 'water';
  every: number | null; // null: no reminder until K sets one
  suggested?: number; // where K's own number starts, for a job without one
  unit: 'days_of_use' | 'months';
  steps: string[];
  why: string;
  after: 'maintenance' | 'burrs' | 'water_profile' | null; // what it does to learning
  includes: string[]; // jobs that are done along with it
  tag: string;
  source: string;
}
export interface UpkeepRules {
  jobs: UpkeepJob[];
  after_every_session: { text: string; tag: string; source: string };
  as_needed: { text: string; tag: string; source: string }[];
  never: { text: string; tag: string; source: string };
}

export interface Rules {
  esp: EspressoRules;
  fil: FilterRules;
  gear: GearRules;
  tasting: TastingRules;
  conv: ConversionRules;
  lib: LibraryRules;
  upkeep: UpkeepRules;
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
  tasting: tastingJson as TastingRules,
  conv: conversionJson as ConversionRules,
  lib: libraryJson as LibraryRules,
  upkeep: maintenanceJson as UpkeepRules,
};
