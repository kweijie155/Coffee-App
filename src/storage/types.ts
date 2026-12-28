// What the app saves on the phone. Shots follow ShotLog, brews BrewLog and beans
// BeanProfile in docs/knowledge-bank/data/schemas.json.
import type { AnchorContext, BrewPlan, Drawdown, DrinkType, FeedMethod, FlushLevel, FoundRecipe, Process, Recommendation, RoastClass, ShotPlan, Taste } from '../engine';
import type { Market } from '../parser/glossary';

export interface Settings {
  id: 'main';
  basket_id: string; // a new one for every new basket
  basket_rated_g: number | null; // the size stamped on it
  max_dose_passing_coin_test_g: number | null; // the largest dose without a deep mark
  feed_method: FeedMethod;
  espresso_rpm: number | null;
  puck_screen: boolean;
  chirp_point: number | null;
  storage_temp_c: number;
  filter_recipe_id: string;
  filter_paper: string; // a name from papers in filter_rules.json, or 'other'
  taste_calibration: TasteCalibration | null;
  setup_done: SetupStep[]; // onboarding steps K has answered or skipped
  upkeep: UpkeepSettings;
}

// since: jobs that were never recorded count from here; null counts the whole log.
// every: K's own number for a job, or null for no reminder.
export interface UpkeepSettings { since: string | null; every: Record<string, number | null> }

export type SetupStep = 'gear' | 'basket' | 'storage' | 'taste';

// The reference cups (10, exercise B): what each cup was, and what K called it.
export interface TasteCalibration {
  at: string;
  answers: { cup: string; called: string }[];
  score: number; // cups named right
  swapped: boolean; // sour called bitter, or bitter called sour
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
  // What a printed roast level turned out to be, once K had dialed it in.
  roast_corrections?: Partial<Record<RoastClass, RoastClass>>;
}

// How a field was read from pasted text.
export interface LabelEvidence {
  confidence: number;
  evidence: string;
}

// The colour of a bag, as eyes see it (OKLCH, src/lib/oklab.ts): the hue in degrees,
// how strong it is, and how light, from 0 to 1.
export interface BagColour { hue: number; chroma: number; light: number }

// The photo K keeps of a bag. The picture itself is in the store photos, so that
// opening the app doesn't load them all. No colour: a white or grey bag.
export interface BeanPhoto { at: string; colour: BagColour | null }
// The one of the beans. light: CIE L*, the white paper beside them is 100 (src/reader/beans.ts).
// Null when it couldn't be measured. The roast level is worked out from it each time.
export interface BeansPhoto { at: string; light: number | null; part: PhotoPart | null }
export interface PhotoPart { x: number; y: number; w: number; h: number } // where the beans are in it, as shares of its width and height
export interface Photo {
  id: string; // the coffee's, and with " beans" behind it for the one of the beans
  image: string; // a JPEG as text (data:image/jpeg;base64,...), so it goes into the backup as it is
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
  roast_class_printed?: RoastClass; // the level on the bag, which K may have corrected since; not there for a guess
  agtron: number | null;
  intended_use: string | null;
  tasting_notes: string;
  decaf: boolean;
  roaster_recipe: string;
  notes: string;
  from_label: Record<string, LabelEvidence>;
  recipes?: FoundRecipe[]; // from elsewhere
  recipe_in_use?: Partial<Record<FoundRecipe['kind'], string>>; // the id of one of them, instead of the app's own
  photo?: BeanPhoto; // of the bag
  beans_photo?: BeansPhoto;
  buy_again?: boolean; // not there until K says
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
  weighed?: { g: number; at: string }; // what K's scale said was left, and when
  best_before: string;
  freezer: FreezerStay[];
}

export interface Shot {
  id: string;
  recommendation_id: string;
  bean_id: string;
  bag_id: string;
  timestamp: string;
  recipe_id?: string; // one of the coffee's recipes from elsewhere; not there for the app's own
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
  basket_rated_g: number | null; // stamped size or coin test result, whichever the dose follows
  basket_id?: string; // missing on shots from before anchors existed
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
  // re_anchor: K chose to start learning again. maintenance: a detergent
  // backflush or a shower-screen soak. upkeep: a job that changes nothing for learning.
  type: 'machine_on' | 'machine_off' | 'gear_changed' | 're_anchor' | 'maintenance' | 'upkeep';
  at: string;
  detail?: Record<string, unknown>; // gear_changed: { field, from, to }. maintenance and upkeep: { job }
}

// A filter brew. K always tastes it, so unlike a shot it always has a taste.
export interface Brew {
  id: string;
  recommendation_id: string;
  bean_id: string;
  bag_id: string;
  timestamp: string;
  recipe_id: string;
  brewer: string;
  filter_paper: string;
  plan: BrewPlan;
  dose_g: number;
  water_g: number;
  water_temp_c: number;
  grind_setting: number;
  grind_rpm?: number;
  total_time_s: number | null; // from the first pour until it has drained; null when K didn't time it
  drawdown: Drawdown;
  taste: Taste;
  notes: string;
  bean_state: 'room' | 'frozen';
  frozen: boolean;
  days_off_roast: number;
  storage_temp_c: number;
  open_date: string | null;
}

// The anchor_context fields in espresso_rules.json: the bag the anchor was
// dialed on, then how that shot was pulled.
export interface SavedAnchorContext extends AnchorContext {
  feed_method: FeedMethod;
  rpm: number | null;
  basket_id: string | null;
  dose_g: number;
  preset: number;
  flush_level: FlushLevel;
  flow_control: 'none';
  puck_screen: boolean;
}

// A balanced shot K confirmed as the starting point for the grinder. Old ones
// stay as history; app/learning.ts picks the one in use.
export interface Anchor {
  id: string;
  kind?: undefined; // only filter anchors have one
  created_at: string;
  shot_id: string;
  shot_at: string; // when that shot was pulled
  bag_id: string;
  feed_method: FeedMethod;
  setting: number;
  context: SavedAnchorContext;
}

// The same for filter, from a balanced brew. The setting is as K dialed it, with
// that coffee's own offsets still in it (normalised in app/filterLearning.ts).
export interface FilterAnchor {
  id: string;
  kind: 'filter';
  created_at: string;
  brew_id: string;
  brew_at: string;
  bag_id: string;
  brewer: string;
  filter_paper: string;
  setting: number;
  context: {
    roast_class: RoastClass;
    roast_confidence: number;
    process: Process | null;
    altitude_band: AnchorContext['altitude_band'];
    recipe_id: string;
    rpm: number | null;
    dose_g: number;
    water_g: number;
    water_temp_c: number;
  };
}
