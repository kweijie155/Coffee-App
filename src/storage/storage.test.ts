import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { recommend } from '../engine';
import { backupFileName, backupReminder, describeBackup, makeBackup, readBackup, restoreBackup, type Backup } from './backup';
import { beanInput, frozenDays, moveBag, userProfile } from './bags';
import { changeSetting, CoffeeDb, defaultSettings, getSettings, STORES } from './db';
import { bag, bean, roaster, shot } from './testData';

const now = new Date('2026-12-22T09:30:00');
let d: CoffeeDb;
let n = 0;

beforeEach(async () => {
  d = new CoffeeDb(`test-${n++}`);
  const recommendation = recommend(beanInput(bean(), bag(), defaultSettings, now), userProfile(defaultSettings), now);
  await d.settings.put({ ...defaultSettings, basket_rated_g: 18, espresso_rpm: 1000 });
  await d.roasters.put(roaster);
  await d.beans.put(bean());
  await d.bags.put(bag({ freezer: [{ in: '2026-12-12', out: '2026-12-15' }] }));
  await d.recommendations.put({ id: 'rec1', bag_id: 'g1', created_at: now.toISOString(), recommendation });
  await d.shots.bulkPut([shot(), shot({ id: 's2', taste: null, yield_g: 8, time_s: 50, notes: 'choked' })]);
  await d.events.put({ id: 'e1', type: 'machine_on', at: now.toISOString() });
});

const exported = async () => JSON.stringify(await makeBackup(now, d));
const edit = async (change: (b: Backup & { stores: Record<string, any[]> }) => void) => {
  const b = JSON.parse(await exported());
  change(b);
  return readBackup(JSON.stringify(b));
};

describe('changing a setting', () => {
  it('keeps both of two changes made at the same moment', async () => {
    await Promise.all([changeSetting('basket_rated_g', 20, d), changeSetting('puck_screen', true, d)]);
    expect(await getSettings(d)).toMatchObject({ basket_rated_g: 20, puck_screen: true, espresso_rpm: 1000 });
  });
  it('logs gear changes, but not the room or a change to the same value', async () => {
    await changeSetting('basket_rated_g', 18, d);
    await changeSetting('storage_temp_c', 24, d);
    await changeSetting('basket_rated_g', 20, d);
    const logged = (await d.events.toArray()).filter((e) => e.type === 'gear_changed');
    expect(logged.map((e) => e.detail)).toEqual([{ field: 'basket_rated_g', from: 18, to: 20 }]);
  });
});

describe('export and import', () => {
  it('gives back identical data on another phone', async () => {
    const read = await readBackup(await exported());
    expect(read).toMatchObject({ ok: true });
    if (!read.ok) return;
    const other = new CoffeeDb(`other-${n}`);
    await other.beans.put(bean({ id: 'old' })); // replaced, not merged
    await restoreBackup(read.backup, other);
    for (const name of STORES.filter((s) => s !== 'settings')) {
      expect(await other.table(name).toArray(), name).toEqual(await d.table(name).toArray());
    }
    expect(await getSettings(other)).toEqual(await getSettings(d));
    expect((await makeBackup(now, other)).stores).toEqual((await makeBackup(now, d)).stores);
    expect(await other.settings.get('backup')).toEqual({ id: 'backup', last_export_at: now.toISOString() });
  });
  it('names the file and says what is in it', async () => {
    expect(backupFileName(now)).toBe('coffee-backup-2026-12-22.json');
    expect(describeBackup(await makeBackup(now, d))).toBe('2 shots, 1 bag, 1 coffee, 1 roaster');
  });
  it('keeps the old data when a restore fails half way', async () => {
    const backup = await makeBackup(now, d);
    backup.stores.shots = [...backup.stores.shots, backup.stores.shots[0]]; // same id twice
    await expect(restoreBackup(backup, d)).rejects.toThrow();
    expect(await d.shots.count()).toBe(2);
    expect(await d.beans.count()).toBe(1);
  });
});

describe('import checks', () => {
  it('turns away files that are not a backup', async () => {
    expect(await readBackup('hello')).toMatchObject({ ok: false });
    expect(await readBackup('null')).toMatchObject({ ok: false });
    expect(await readBackup('{"app":"other"}')).toMatchObject({ ok: false });
    expect(await readBackup('{"app":"coffee-app"}')).toMatchObject({ ok: false });
  });
  it.each<[string, (b: any) => void, RegExp]>([
    ['a newer version', (b) => { b.schema_version = 99; }, /newer version/],
    ['a basket of 0', (b) => { b.stores.settings[0].basket_rated_g = 0; }, /basket_rated_g/],
    ['an unknown filter recipe', (b) => { b.stores.settings[0].filter_recipe_id = 'moon'; }, /"moon"/],
    ['a bag without its coffee', (b) => { b.stores.beans = []; }, /1 bags point/],
    ['a shot without its recipe', (b) => { b.stores.recommendations = []; }, /2 shots point/],
    ['a date that does not exist', (b) => { b.stores.bags[0].roast_date = '2026-02-31'; }, /date that does not exist/],
    ['a dose typed as text', (b) => { b.stores.shots[0].dose_g = '18'; }, /dose_g/],
    ['an empty recipe', (b) => { b.stores.recommendations[0].recommendation = {}; }, /recommendation/],
    ['a taste off the scale', (b) => { b.stores.shots[0].taste.extraction = 3; }, /taste/],
    ['a missing store', (b) => { delete b.stores.shots; }, /shots/],
    ['an unknown country', (b) => { b.stores.roasters[0].market = 'XX'; }, /"XX"/],
  ])('refuses %s', async (_, change, problem) => {
    const r = await edit(change);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems.join(' ')).toMatch(problem);
  });
});

describe('backup reminder', () => {
  const state = (last_export_at: string) => ({ id: 'backup' as const, last_export_at });
  it('stays quiet until there is something to lose', () => {
    expect(backupReminder(0, undefined, now)).toBeNull();
    expect(backupReminder(1, undefined, now)).toMatch(/only on this phone/);
  });
  it('speaks up after more than 7 days', () => {
    expect(backupReminder(5, state('2026-12-15T09:00:00'), now)).toBeNull();
    expect(backupReminder(5, state('2026-12-14T09:00:00'), now)).toBe('Your last backup was 8 days ago.');
  });
});

describe('bag dates', () => {
  it('counts whole local days off roast, whatever the time of day', () => {
    const days = (time: string) => beanInput(bean(), bag({ roast_date: '2026-12-21' }), defaultSettings, new Date(`2026-12-22T${time}`)).days_off_roast;
    expect([days('00:01:00'), days('23:59:00')]).toEqual([1, 1]);
  });
  it('leaves freezer days out of the age at room temperature', () => {
    const b = bag({ roast_date: '2026-12-01', freezer: [{ in: '2026-12-05', out: '2026-12-15' }, { in: '2026-12-20', out: null }] });
    expect(frozenDays(b, '2026-12-22')).toBe(12);
    expect(beanInput(bean(), b, defaultSettings, now)).toMatchObject({ days_off_roast: 21, days_room: 9, frozen: true });
  });
  it('records freezer and finish dates as a bag moves', () => {
    const frozen = moveBag(bag(), 'frozen', '2026-12-16');
    expect(frozen).toMatchObject({ status: 'frozen', freezer: [{ in: '2026-12-16', out: null }] });
    const out = moveBag(frozen, 'active', '2026-12-20');
    expect(out).toMatchObject({ status: 'active', freezer: [{ in: '2026-12-16', out: '2026-12-20' }], open_date: '2026-12-10' });
    const done = moveBag(out, 'finished', '2026-12-22');
    expect(done.finished_date).toBe('2026-12-22');
    expect(moveBag(done, 'active', '2026-12-23').finished_date).toBeNull();
    expect(frozen.freezer[0].out).toBeNull(); // the original isn't changed
  });
  it('opens a bag on the day it first becomes active', () => {
    const frozen = bag({ status: 'frozen', open_date: null, freezer: [{ in: '2026-12-05', out: null }] });
    expect(moveBag(frozen, 'active', '2026-12-20').open_date).toBe('2026-12-20');
  });
});
