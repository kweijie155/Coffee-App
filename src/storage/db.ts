import Dexie, { type Table } from 'dexie';
import { defaultRules } from '../engine';
import type { Anchor, AppEvent, BackupState, Bag, Bean, Brew, FilterAnchor, Photo, Roaster, SavedRecommendation, Settings, Shot } from './types';

export const STORES = ['settings', 'roasters', 'beans', 'bags', 'shots', 'brews', 'recommendations', 'anchors', 'events', 'photos'] as const;
export type StoreName = (typeof STORES)[number];

// Dexie is a small wrapper around IndexedDB, the browser's own database. The
// text after each store lists its key and the fields it can be searched by.
export class CoffeeDb extends Dexie {
  settings!: Table<Settings | BackupState, string>;
  roasters!: Table<Roaster, string>;
  beans!: Table<Bean, string>;
  bags!: Table<Bag, string>;
  shots!: Table<Shot, string>;
  brews!: Table<Brew, string>;
  recommendations!: Table<SavedRecommendation, string>;
  anchors!: Table<Anchor | FilterAnchor, string>;
  events!: Table<AppEvent, string>;
  photos!: Table<Photo, string>;

  constructor(name = 'coffee-app') {
    super(name);
    this.version(1).stores({
      settings: 'id',
      roasters: 'id, name',
      beans: 'id, roaster_id',
      bags: 'id, bean_id, status',
      shots: 'id, bag_id, timestamp',
      brews: 'id',
      recommendations: 'id, bag_id',
      anchors: 'id',
      events: 'id, type, at',
    });
    this.version(2).stores({ photos: 'id' });
    // An app that was here before upkeep counts from now on, so nothing is overdue on
    // the first morning.
    this.version(3).stores({}).upgrade(async (t) => {
      const row = (await t.table('settings').get('main')) as Settings | undefined;
      if (row) await t.table('settings').put({ ...row, upkeep: { since: new Date().toISOString(), every: {} } });
    });
  }
}

export const db = new CoffeeDb();

// The papers the rules know something about, and any other one.
export const PAPERS = [...Object.keys(defaultRules.fil.papers.relative_total_time_vs_hario_tabbed), 'other'];

export const defaultSettings: Settings = {
  id: 'main',
  basket_id: 'basket-1',
  basket_rated_g: null,
  max_dose_passing_coin_test_g: null,
  feed_method: 'slow',
  espresso_rpm: null,
  puck_screen: false,
  chirp_point: null,
  storage_temp_c: defaultRules.gear.storage.default_if_unknown,
  filter_recipe_id: 'hoffmann_switch',
  filter_paper: defaultRules.gear.filter_brewer.paper,
  taste_calibration: null,
  setup_done: [],
  upkeep: { since: null, every: {} },
};

export async function getSettings(d: CoffeeDb = db): Promise<Settings> {
  return { ...defaultSettings, ...((await d.settings.get('main')) as Settings | undefined) };
}

type Changes = Partial<Omit<Settings, 'id'>>;

// Settings that describe the gear. Changing one is logged, so learning can tell
// the shots before and after it apart.
const GEAR: (keyof Changes)[] = ['basket_id', 'basket_rated_g', 'max_dose_passing_coin_test_g', 'feed_method', 'espresso_rpm', 'puck_screen', 'chirp_point', 'filter_recipe_id', 'filter_paper'];

// Changes settings. The rest of the row is read inside the transaction, so two
// changes made at the same moment (leaving a field by tapping a tick box) can't
// undo each other. During setup K is describing the gear, not changing it, so
// nothing is logged then.
export async function changeSettings(changes: Changes, { log = true } = {}, d: CoffeeDb = db): Promise<void> {
  await d.transaction('rw', d.settings, d.events, async () => {
    const settings = await getSettings(d);
    await d.settings.put({ ...settings, ...changes });
    if (!log) return;
    for (const field of GEAR) {
      if (field in changes && changes[field] !== settings[field]) await logEvent('gear_changed', { field, from: settings[field], to: changes[field] }, d);
    }
  });
}

// Gives back the event's id, so it can be undone.
export async function logEvent(type: AppEvent['type'], detail?: AppEvent['detail'], d: CoffeeDb = db): Promise<string> {
  const id = newId();
  await d.events.add({ id, type, at: new Date().toISOString(), ...(detail ? { detail } : {}) });
  return id;
}

export const newId = () => crypto.randomUUID();
