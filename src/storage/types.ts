// What the app saves on the phone. Shots follow ShotLog and beans follow
// BeanProfile in docs/knowledge-bank/data/schemas.json.
import type { DrinkType, FeedMethod, FlushLevel, Process, Recommendation, RoastClass, ShotPlan, Taste } from '../engine';
import type { Market } from '../parser/glossary';

export interface Settings {
  id: 'main';
  basket_rated_g: number | null; // null until K knows it
  feed_method: FeedMethod;
  espresso_rpm: number | null;
  puck_screen: boolean;
  chirp_point: number | null;
  storage_temp_c: number;
  filter_recipe_id: string;
}

// Kept apart from Settings, so exporting doesn't change the data exported.
export interface BackupState {
  id: 'backup';
  last_export_at: string;
}

export interface Roaster {
  id: string;
  name: string;
  market: Market; // decides whether 03/04 is April or March
}

// How a field was read from pasted text.
export interface LabelEvidence {
  confidence: number;
  evidence: string;
}

export interface Bean {
  id: string;
  created_at: string;
  roaster_id: string | null;
  coffee_name: string;
  origin_country: string | null;
  region: string;
  producer_or_farm: string;
  variety: string;
  species: string[];
  process_normalised: Process;
  altitude_masl: { min: number | null; max: number | null; defaulted_from_origin: boolean };
  roast_class_resolved: RoastClass;
  roast_class_confidence: number;
  agtron: number | null;
  intended_use: string | null;
  tasting_notes: string;
  decaf: boolean;
  roaster_recipe: string;
  notes: string;
  from_label: Record<string, LabelEvidence>;
}

export interface FreezerStay {
  in: string; // YYYY-MM-DD
  out: string | null; // null while it is still in the freezer
}

export type BagStatus = 'active' | 'frozen' | 'finished';

export interface Bag {
  id: string;
  bean_id: string;
  created_at: string;
  status: BagStatus;
  roast_date: string; // YYYY-MM-DD
  open_date: string | null;
  finished_date: string | null;
  net_weight_g: number | null;
  best_before: string;
  freezer: FreezerStay[];
}

export interface Shot {
  id: string;
  recommendation_id: string;
  bean_id: string;
  bag_id: string;
  timestamp: string;
  plan: ShotPlan;
  dose_g: number;
  yield_g: number;
  time_s: number;
  first_drip_s: number | null;
  timer_source: 'app' | 'lever_up' | 'first_drip';
  grind_setting: number;
  grind_rpm?: number;
  feed_method: FeedMethod;
  tca_preset: number;
  flush_level: FlushLevel;
  flush_s: number;
  drink_type: DrinkType;
  taste: Taste | null;
  spurts: boolean;
  uneven_side: boolean;
  channeling_seen: boolean;
  notes: string;
  puck_prep: string[];
  basket_rated_g: number | null;
  bean_state: 'room' | 'frozen';
  frozen: boolean;
  days_off_roast: number;
  storage_temp_c: number;
  open_date: string | null;
  warmup_minutes: number | null;
  idle_minutes_before_shot: number | null;
  milk_drinks_before_shot: number;
  session_shot_index: number;
  flow_control: 'none';
  preinfusion_mode: 'stock';
}

export interface SavedRecommendation {
  id: string;
  bag_id: string;
  created_at: string;
  recommendation: Recommendation;
}

export interface AppEvent {
  id: string;
  type: 'machine_on' | 'machine_off' | 'gear_changed';
  at: string;
  detail?: Record<string, unknown>;
}

// Filled from milestones 4 (brews) and 5 (anchors). They exist now so that
// export files keep one shape.
export interface Brew {
  id: string;
}
export interface Anchor {
  id: string;
}
