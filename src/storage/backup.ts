// Export everything to one JSON file, and read one back (SPEC section 8).
import type { ValidateFunction } from 'ajv';
import { APP_VERSION, BACKUP_REMINDER_DAYS, SCHEMA_VERSION } from '../config';
import { defaultRules, type FoundRecipe } from '../engine';
import { daysBetween, localDate, makeDate } from '../lib/dates';
import { glossary } from '../parser/glossary';
import { db, defaultSettings, PAPERS, STORES, type CoffeeDb, type StoreName } from './db';
import { beansPhotoId } from './photos';
import type { Anchor, AppEvent, BackupState, Bag, Bean, Brew, FilterAnchor, Photo, Roaster, SavedRecommendation, Settings, Shot } from './types';

export interface Backup {
  app: 'coffee-app';
  app_version: string;
  schema_version: number;
  knowledge_bank_version: string;
  exported_at: string;
  stores: Record<StoreName, { id: string }[]>;
}

export const backupFileName = (now: Date) => `coffee-backup-${localDate(now)}.json`;

export async function makeBackup(now: Date, d: CoffeeDb = db): Promise<Backup> {
  const stores = {} as Backup['stores'];
  // One read transaction, so a shot saved meanwhile can't be half included.
  await d.transaction('r', STORES.map((s) => d.table(s)), async () => {
    for (const name of STORES) stores[name] = await d.table(name).toArray();
  });
  // Settings saved by an older version of the app may miss newer fields.
  stores.settings = stores.settings.filter((row) => row.id !== 'backup').map((row) => ({ ...defaultSettings, ...row }));
  return {
    app: 'coffee-app',
    app_version: APP_VERSION,
    schema_version: SCHEMA_VERSION,
    knowledge_bank_version: defaultRules.esp.version,
    exported_at: now.toISOString(),
    stores,
  };
}

export async function markExported(at: string, d: CoffeeDb = db): Promise<void> {
  await d.settings.put({ id: 'backup', last_export_at: at });
}

// Ajv is only needed to import, so it loads then and not at every start.
let validator: Promise<ValidateFunction> | undefined;
function getValidator(): Promise<ValidateFunction> {
  validator ??= (async () => {
    const [{ default: Ajv2020 }, { default: schemas }, { default: exportSchema }] = await Promise.all([
      import('ajv/dist/2020'),
      import('../../docs/knowledge-bank/data/schemas.json'),
      import('./export-schema.json'),
    ]);
    const ajv = new Ajv2020({ strict: false, allErrors: true, validateFormats: false });
    ajv.addSchema(schemas, 'schemas.json');
    return ajv.compile(exportSchema);
  })();
  return validator;
}

export type ReadResult = { ok: true; backup: Backup } | { ok: false; problems: string[] };

// What each older version's settings miss, to bring a file up to today's shape
// one version at a time.
const MIGRATE: Record<number, (settings: Partial<Settings>, backup: Backup) => Partial<Settings>> = {
  // Before calibration: no basket id, coin test, taste check or setup steps.
  // Those start empty, so K goes through setup.
  1: (row) => ({ ...defaultSettings, ...row }),
  // Before brews could be logged: no filter paper.
  2: (row) => ({ filter_paper: defaultSettings.filter_paper, ...row }),
  // Before recipes from elsewhere. Those are extra, so nothing is missing.
  3: (row) => row,
  // Before photos of the bags. Its store is made below.
  4: (row) => row,
  // Before photos of the beans. Those are extra too.
  5: (row) => row,
  // Before upkeep. It counts from the day the file was saved.
  6: (row, { exported_at }) => ({ ...row, upkeep: { since: exported_at, every: {} } }),
};
function migrate(backup: Backup): Backup {
  const step = MIGRATE[backup.schema_version];
  if (!step || !Array.isArray(backup.stores?.settings)) return backup;
  return migrate({
    ...backup,
    schema_version: backup.schema_version + 1,
    stores: { ...backup.stores, photos: backup.stores.photos ?? [], settings: backup.stores.settings.map((row) => step(row as Partial<Settings>, backup) as { id: string }) },
  });
}

// Everything a schema can't say: links between rows, real dates, known names.
function checkLinks(b: Backup): string[] {
  const problems: string[] = [];
  const rows = <T>(name: StoreName) => b.stores[name] as unknown as T[];
  const ids = (name: StoreName) => new Set(b.stores[name].map((r) => r.id));
  for (const name of STORES) {
    if (ids(name).size !== b.stores[name].length) problems.push(`Two entries in ${name} have the same id.`);
  }
  const [roasters, beans, bags, recommendations] = [ids('roasters'), ids('beans'), ids('bags'), ids('recommendations')];
  const missing = (what: string, n: number) => n > 0 && problems.push(`${n} ${what}.`);
  missing('coffees point to a roaster that is not in the file', rows<Bean>('beans').filter((x) => x.roaster_id !== null && !roasters.has(x.roaster_id)).length);
  missing('bags point to a coffee that is not in the file', rows<Bag>('bags').filter((x) => !beans.has(x.bean_id)).length);
  missing('shots point to a bag, coffee or recipe that is not in the file', rows<Shot>('shots').filter((x) => !bags.has(x.bag_id) || !beans.has(x.bean_id) || !recommendations.has(x.recommendation_id)).length);
  missing('brews point to a bag, coffee or recipe that is not in the file', rows<Brew>('brews').filter((x) => !bags.has(x.bag_id) || !beans.has(x.bean_id) || !recommendations.has(x.recommendation_id)).length);
  const recipesOf = (beanId: string, kind: FoundRecipe['kind']) => (rows<Bean>('beans').find((x) => x.id === beanId)?.recipes ?? []).filter((r) => r.kind === kind).map((r) => r.id);
  const own = defaultRules.fil.recipes.map((r) => r.id);
  missing('shots were pulled with a recipe that is not in the file', rows<Shot>('shots').filter((x) => x.recipe_id !== undefined && !recipesOf(x.bean_id, 'espresso').includes(x.recipe_id)).length);
  missing('brews were made with a recipe that is not in the file', rows<Brew>('brews').filter((x) => ![...own, ...recipesOf(x.bean_id, 'filter')].includes(x.recipe_id)).length);
  const [shots, brews] = [ids('shots'), ids('brews')];
  const anchors = rows<Anchor | FilterAnchor>('anchors');
  missing('grinder anchors point to a shot, brew or bag that is not in the file', anchors.filter((x) => !(x.kind === 'filter' ? brews.has(x.brew_id) : shots.has(x.shot_id)) || !bags.has(x.bag_id)).length);
  missing('recipes point to a bag that is not in the file', rows<SavedRecommendation>('recommendations').filter((x) => !bags.has(x.bag_id)).length);
  const ofBeans = new Set([...beans].map(beansPhotoId));
  missing('photos belong to a coffee that is not in the file', rows<Photo>('photos').filter((x) => !beans.has(x.id) && !ofBeans.has(x.id)).length);

  const realDay = (day: string | null) => {
    if (day === null) return true;
    const [y, m, d] = day.split('-').map(Number);
    return makeDate(y, m, d) === day;
  };
  const badDates = rows<Bag>('bags').filter(
    (x) => ![x.roast_date, x.open_date, x.finished_date, ...x.freezer.flatMap((s) => [s.in, s.out])].every(realDay),
  );
  missing('bags have a date that does not exist', badDates.length);
  // The learning goes by these times, so an unreadable one would mix things up.
  const unreadable = (iso: string) => Number.isNaN(Date.parse(iso));
  missing('shots have no readable time', rows<Shot>('shots').filter((x) => unreadable(x.timestamp)).length);
  missing('brews have no readable time', rows<Brew>('brews').filter((x) => unreadable(x.timestamp)).length);
  missing('bags have no readable time', rows<Bag>('bags').filter((x) => unreadable(x.created_at)).length);
  missing('bags have no readable time for when they were weighed', rows<Bag>('bags').filter((x) => x.weighed && unreadable(x.weighed.at)).length);
  missing('events have no readable time', rows<AppEvent>('events').filter((x) => unreadable(x.at)).length);
  missing('settings have no readable start for upkeep', rows<Settings>('settings').filter((x) => x.upkeep.since !== null && unreadable(x.upkeep.since)).length);
  missing('grinder anchors have no readable time', anchors.filter((x) => unreadable(x.created_at) || unreadable(x.kind === 'filter' ? x.brew_at : x.shot_at)).length);

  if (unreadable(b.exported_at)) problems.push('The backup itself has no readable time.');

  const settings = rows<Settings>('settings')[0];
  if (settings?.taste_calibration && unreadable(settings.taste_calibration.at)) problems.push('The taste check has no readable time.');
  if (settings && !defaultRules.fil.recipes.some((r) => r.id === settings.filter_recipe_id)) {
    problems.push(`This app doesn't know the filter recipe "${settings.filter_recipe_id}".`);
  }
  if (settings && !PAPERS.includes(settings.filter_paper)) problems.push(`This app doesn't know the filter paper "${settings.filter_paper}".`);
  for (const r of rows<Roaster>('roasters')) {
    if (!(r.market in glossary.date_rules.default_order_by_market)) problems.push(`${r.name} has an unknown country code "${r.market}".`);
  }
  return problems;
}

// Check a chosen file before anything is replaced.
export async function readBackup(text: string): Promise<ReadResult> {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, problems: ['This file is not JSON, so it is not a coffee backup.'] };
  }
  const head = data as Partial<Backup> | null;
  if (head?.app !== 'coffee-app') return { ok: false, problems: ['This file is not a coffee backup.'] };
  if (typeof head.schema_version === 'number' && head.schema_version > SCHEMA_VERSION) {
    return { ok: false, problems: ['This backup comes from a newer version of the app. Update the app first.'] };
  }
  const backup = migrate(data as Backup);
  const validate = await getValidator();
  if (!validate(backup)) {
    const problems = (validate.errors ?? []).map((e) => `${e.instancePath || 'The file'} ${e.message ?? 'is not valid'}`);
    return { ok: false, problems: [...new Set(problems)].slice(0, 5) };
  }
  const problems = checkLinks(backup);
  return problems.length ? { ok: false, problems } : { ok: true, backup };
}

// Replace everything with the backup. One transaction: if any part fails, the
// phone keeps the data it had.
export async function restoreBackup(backup: Backup, d: CoffeeDb = db): Promise<void> {
  await d.transaction('rw', STORES.map((s) => d.table(s)), async () => {
    for (const name of STORES) {
      await d.table(name).clear();
      await d.table(name).bulkAdd(backup.stores[name]);
    }
    await markExported(backup.exported_at, d);
  });
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function describeBackup(b: Backup): string {
  const s = b.stores;
  return [plural(s.shots.length, 'shot'), plural(s.brews.length, 'brew'), plural(s.bags.length, 'bag'), plural(s.beans.length, 'coffee'), plural(s.roasters.length, 'roaster'), ...(s.photos.length ? [plural(s.photos.length, 'photo')] : [])].join(', ');
}

// Why K should export now, or null if there is no need.
export function backupReminder(logged: number, state: BackupState | undefined, now: Date): string | null {
  if (!state) return logged > 0 ? 'Your log is only on this phone. Save a backup.' : null;
  const days = daysBetween(localDate(new Date(state.last_export_at)), localDate(now));
  return days > BACKUP_REMINDER_DAYS ? `Your last backup was ${days} days ago.` : null;
}
