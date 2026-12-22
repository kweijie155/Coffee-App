import Dexie, { type Table } from 'dexie';
import { defaultRules } from '../engine';
import type { Anchor, AppEvent, BackupState, Bag, Bean, Brew, Roaster, SavedRecommendation, Settings, Shot } from './types';

export const STORES = ['settings', 'roasters', 'beans', 'bags', 'shots', 'brews', 'recommendations', 'anchors', 'events'] as const;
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
  anchors!: Table<Anchor, string>;
  events!: Table<AppEvent, string>;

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
  }
}

export const db = new CoffeeDb();

export const defaultSettings: Settings = {
  id: 'main',
  basket_rated_g: null,
  feed_method: 'slow',
  espresso_rpm: null,
  puck_screen: false,
  chirp_point: null,
  storage_temp_c: defaultRules.gear.storage.default_if_unknown,
  filter_recipe_id: 'hoffmann_switch',
};

export async function getSettings(d: CoffeeDb = db): Promise<Settings> {
  return { ...defaultSettings, ...((await d.settings.get('main')) as Settings | undefined) };
}

// Changes one setting. The rest of the row is read inside the transaction, so
// two changes made at the same moment (leaving a field by tapping a tick box)
// can't undo each other.
export async function changeSetting<K extends Exclude<keyof Settings, 'id'>>(field: K, value: Settings[K], d: CoffeeDb = db): Promise<void> {
  await d.transaction('rw', d.settings, d.events, async () => {
    const settings = await getSettings(d);
    if (settings[field] === value) return;
    await d.settings.put({ ...settings, [field]: value });
    // Gear changes are logged, so learning can tell shots before and after
    // apart later on.
    if (field !== 'storage_temp_c') {
      await d.events.add({ id: newId(), type: 'gear_changed', at: new Date().toISOString(), detail: { field, from: settings[field], to: value } });
    }
  });
}

export const newId = () => crypto.randomUUID();
