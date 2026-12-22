// Sample rows for tests only. Nothing in the app imports this file.
import type { LogData } from '../app/learning';
import { defaultSettings } from './db';
import type { Bag, Bean, Roaster, Shot } from './types';

export const roaster: Roaster = { id: 'r1', name: 'Test Roaster', market: 'SG' };

export const bean = (changes: Partial<Bean> = {}): Bean => ({
  id: 'b1', created_at: '2026-12-10T02:00:00.000Z', roaster_id: 'r1', coffee_name: 'Kochere', origin_country: 'Ethiopia',
  region: '', producer_or_farm: '', variety: 'Heirloom', species: ['arabica'], process_normalised: 'washed',
  altitude_masl: { min: 1950, max: 2200, defaulted_from_origin: false }, roast_class_resolved: 'light', roast_class_confidence: 0.9,
  agtron: null, intended_use: null, tasting_notes: 'jasmine', decaf: false, roaster_recipe: '', notes: '',
  from_label: { process_normalised: { confidence: 0.9, evidence: 'Washed' } }, ...changes,
});

export const bag = (changes: Partial<Bag> = {}): Bag => ({
  id: 'g1', bean_id: 'b1', created_at: '2026-12-10T02:00:00.000Z', status: 'active', roast_date: '2026-12-01', open_date: '2026-12-10',
  finished_date: null, net_weight_g: 250, best_before: '', freezer: [], ...changes,
});

export const shot = (changes: Partial<Shot> = {}): Shot => ({
  id: 's1', recommendation_id: 'rec1', bean_id: 'b1', bag_id: 'g1', timestamp: '2026-12-20T01:00:00.000Z',
  plan: { dose_g: 18, yield_g: 45, grind_setting: 1.55, tca_preset: 3, flush_level: 'hot' },
  dose_g: 18, yield_g: 45, time_s: 32, first_drip_s: 7.5, timer_source: 'app', grind_setting: 1.55, feed_method: 'slow',
  tca_preset: 3, flush_level: 'hot', flush_s: 0, drink_type: 'straight', taste: { extraction: 0, strength: 0, flags: [], tasted_in: 'straight' },
  spurts: false, uneven_side: false, channeling_seen: false, notes: '', puck_prep: [], basket_rated_g: 18, bean_state: 'room', frozen: false,
  days_off_roast: 19, storage_temp_c: 30, open_date: '2026-12-10', warmup_minutes: 35, idle_minutes_before_shot: null,
  milk_drinks_before_shot: 0, session_shot_index: 1, flow_control: 'none', preinfusion_mode: 'stock', ...changes,
});

export const logData = ({ beans = [bean()], ...rest }: Partial<Omit<LogData, 'beans'>> & { beans?: Bean[] } = {}): LogData => ({
  settings: { ...defaultSettings, basket_rated_g: 18, espresso_rpm: 1000 }, roasters: [roaster], beans: new Map(beans.map((b) => [b.id, b])),
  bags: [bag()], shots: [], events: [], anchors: [], ...rest,
});
