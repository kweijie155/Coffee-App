export type RoastClass =
  | 'very_light'
  | 'light'
  | 'medium_light'
  | 'medium'
  | 'medium_dark'
  | 'dark';

export type Process = 'washed' | 'natural' | 'honey' | 'experimental' | 'wet_hulled';

export type AltitudeBand = 'low' | 'medium' | 'high';

// What the app knows about a bag. Field names match the golden case inputs.
export interface BeanInput {
  id?: string;
  roast_class: RoastClass;
  roast_confidence: number;
  process?: Process | null;
  altitude_min?: number | null;
  altitude_max?: number | null;
  decaf?: boolean;
  species?: string[];
  frozen?: boolean;
  days_off_roast?: number | null;
  days_room?: number | null; // days at room temperature; frozen days excluded
  storage_temp_c?: number | null;
}

// The minimum features() needs. Both a prepared bean and an anchor context fit.
export interface FeatureBean {
  roast_class: RoastClass;
  roast_confidence: number;
  process?: Process | string | null;
  altitude_band?: AltitudeBand | null;
  decaf?: boolean;
  species?: string[];
  frozen?: boolean;
  effective_age_days: number;
}

export interface PreparedBean extends BeanInput {
  species: string[];
  altitude_band: AltitudeBand | null;
  effective_age_days: number;
}

// The bag the espresso anchor was dialed on (07, "Anchor context").
export interface AnchorContext {
  roast_class: RoastClass;
  process: Process | string | null;
  altitude_band: AltitudeBand | null;
  decaf: boolean;
  species: string[];
  frozen: boolean;
  effective_age_days: number;
  roast_confidence: number;
  recipe_grind_steps?: number; // dialed with a recipe from elsewhere, whose time asked for this much of the grind
}

// What K's own shots taught about a bag (07, step 5). app/learning.ts works it
// out from the log every time; nothing here is stored. "from" says which shots,
// for "How this was worked out".
export interface Learned {
  grind_offset?: { source: 'dialed_offset' | 'similar_coffee'; steps: number; from: string };
  ratio?: { value: number; from: string }; // replaces the roast level's usual ratio
  window_shift?: { seconds: number; from: string };
  sensitivity?: { b: number; from: string };
  aging?: { steps_per_day: number; from: string };
}

// What a rule did to the recipe. A plain name is a nudge (added to what was
// there) and zeros are left out. "set_" names, and everything below them, are
// the value itself.
export interface RuleEffect {
  grind_steps?: number;
  temp_c?: number;
  ratio?: number;
  dose_g?: number;
  set_grind_steps?: number;
  set_grind_setting?: number;
  set_temp_c?: number;
  set_ratio?: number;
  set_dose_g?: number;
  yield_range_g?: number[];
  time_window_s?: number[];
  tca_preset?: number;
  flush_level?: FlushLevel;
  min_rest_days?: number;
  water_g?: number;
  grind_setting?: number;
  anchor_setting?: number; // where the grind steps are counted from
  rpm?: number;
  time_per_step?: number; // learned: how much one step changes the flow time, as a fraction
  drift_per_10_days?: number; // learned: grind steps for every 10 days of age
}

// A raw tag is whatever the JSON says, e.g. "consensus_direction".
export interface TraceEntry {
  rule_id: string;
  tag: string;
  effect: RuleEffect;
}

export interface Features {
  grind: number;
  temp: number;
  ratio: number;
  dose: number;
  trace: TraceEntry[];
}

export type EspressoMode = 'classic' | 'fast_flow';
export type FlushLevel = 'hot' | 'standard' | 'cool';

export interface EspressoRecipe {
  mode: EspressoMode;
  dose_g: number;
  dose_note: string | null;
  ratio: number;
  yield_g: number;
  yield_range_g: [number, number];
  time_window_s: [number, number];
  target_temp_c: number;
  tca_preset: number;
  flush_level: FlushLevel;
  flush_s: number;
  flush_instruction: string;
  grind_setting: number;
  grind_offset_steps: number;
  anchor_setting: number; // the dial setting the offset starts from
  effective_age_days: number;
  rest_warning: string | null;
  uncalibrated: boolean;
  rule_trace: TraceEntry[];
}

export interface FilterRecipe {
  recipe_id: string;
  dose_g: number | null;
  water_g: number | null;
  ice_g: number | null;
  water_temp_c: number;
  grind_setting: number;
  grind_rpm: number;
  anchor_setting: number;
  target_total: string | null;
  uncalibrated: boolean;
  // Only in K's own recipe for a coffee, when they differ from the recipe.
  steep_s?: number;
  technique?: string;
  rule_trace: TraceEntry[];
}

// A recipe K found: on the bag, on a website, or in an answer from a chat app. It
// stays as they wrote it. convert.ts carries it over to K's gear.
export interface FoundRecipe {
  id: string;
  kind: 'espresso' | 'filter';
  added_at: string;
  by: string; // who says so
  url: string | null;
  fit: 'this_coffee' | 'this_roaster' | 'similar_coffee' | 'method' | null; // what it was made for
  why: string;
  dose_g: number | null;
  out_g: number | null; // in the cup for espresso, all the water for filter
  ratio: number | null; // only when one of the two above is missing
  temp_c: number | null;
  time_s: [number, number] | null;
  from_first_drip: boolean; // espresso: they start the clock at the first drip
  gear: string; // the machine or the brewer, in their words
  grinder: string;
  grind: string; // "24 clicks", "medium-fine"
  steps: FoundStep[];
  notes: string;
  on_bag?: true; // read from the text on the bag, and changed along with it
  page_seen?: false; // from when Claude searched for recipes: it never came across the page it names
}

export interface FoundStep {
  at_s: number;
  to_g: number | null; // what the scale shows after it
  say: string; // with {g} for its water
  valve: 'open' | 'closed' | null; // from this step on, when it says so
}

// What a found espresso recipe changes in the app's own (espressoSource).
export interface EspressoSource {
  by: string;
  dose_g: number | null;
  ratio: number | null;
  temp_c: number | null;
  window_shift_s: number; // how far the time window moves towards their time
  grind_steps: number; // the grind that goes with it
}
