import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { recommend } from '../engine';
import { espressoFound, v60Found } from '../engine/testRecipes';
import { backupFileName, backupReminder, describeBackup, makeBackup, readBackup, restoreBackup, type Backup } from './backup';
import { basketRating, beanInput, frozenDays, moveBag, userProfile } from './bags';
import { changeSettings, CoffeeDb, defaultSettings, getSettings, STORES } from './db';
import { filterAnchorFrom } from '../app/filterLearning';
import { anchorFrom } from '../app/learning';
import { bag, bean, brew, logData, roaster, shot } from './testData';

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
  await d.recommendations.bulkPut(['rec1', 'rec2'].map((id) => ({ id, bag_id: 'g1', created_at: now.toISOString(), recommendation })));
  await d.shots.bulkPut([shot(), shot({ id: 's2', taste: null, yield_g: 8, time_s: 50, notes: 'choked' })]);
  await d.brews.put(brew());
  await d.events.bulkPut([
    { id: 'e1', type: 'machine_on', at: now.toISOString() },
    { id: 'e2', type: 're_anchor', at: '2026-12-01T00:00:00.000Z' },
    { id: 'e3', type: 'maintenance', at: '2026-12-02T00:00:00.000Z' },
  ]);
  await d.anchors.bulkPut([anchorFrom(shot(), logData(), 'a1', now), filterAnchorFrom(brew(), logData(), 'a2', now)]);
});

const exported = async () => JSON.stringify(await makeBackup(now, d));
const edit = async (change: (b: Backup & { stores: Record<string, any[]> }) => void) => {
  const b = JSON.parse(await exported());
  change(b);
  return readBackup(JSON.stringify(b));
};

describe('changing a setting', () => {
  it('keeps both of two changes made at the same moment', async () => {
    await Promise.all([changeSettings({ basket_rated_g: 20 }, {}, d), changeSettings({ puck_screen: true }, {}, d)]);
    expect(await getSettings(d)).toMatchObject({ basket_rated_g: 20, puck_screen: true, espresso_rpm: 1000 });
  });
  it('logs gear changes, but not the room or a change to the same value', async () => {
    await changeSettings({ basket_rated_g: 18, storage_temp_c: 24 }, {}, d);
    await changeSettings({ basket_rated_g: 20 }, {}, d);
    await changeSettings({ espresso_rpm: 900 }, { log: false }, d); // an answer during setup
    const logged = (await d.events.toArray()).filter((e) => e.type === 'gear_changed');
    expect(logged.map((e) => e.detail)).toEqual([{ field: 'basket_rated_g', from: 18, to: 20 }]);
  });
  it('starts with the paper in gear.json, and logs another one', async () => {
    expect((await getSettings(d)).filter_paper).toBe('hario_tabbed');
    await changeSettings({ filter_paper: 'cafec_t90' }, {}, d);
    const logged = (await d.events.toArray()).filter((e) => e.type === 'gear_changed');
    expect(logged.map((e) => e.detail)).toEqual([{ field: 'filter_paper', from: 'hario_tabbed', to: 'cafec_t90' }]);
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
    expect(describeBackup(await makeBackup(now, d))).toBe('2 shots, 1 brew, 1 bag, 1 coffee, 1 roaster');
  });
  it('keeps the old data when a restore fails half way', async () => {
    const backup = await makeBackup(now, d);
    backup.stores.shots = [...backup.stores.shots, backup.stores.shots[0]]; // same id twice
    await expect(restoreBackup(backup, d)).rejects.toThrow();
    expect(await d.shots.count()).toBe(2);
    expect(await d.beans.count()).toBe(1);
  });
});

describe('a backup from before calibration (version 1)', () => {
  it('can also be saved by this version before K answers any question', async () => {
    const { basket_id: _b, taste_calibration: _t, setup_done: _s, ...old } = await getSettings(d);
    await d.settings.put(old as never);
    expect(await readBackup(await exported())).toMatchObject({ ok: true, backup: { stores: { settings: [{ setup_done: [], taste_calibration: null }] } } });
  });
  const NEW = ['basket_id', 'max_dose_passing_coin_test_g', 'taste_calibration', 'setup_done', 'filter_paper', 'upkeep'];
  it('still imports, with every shot, and asks the setup questions', async () => {
    const read = await edit((b) => {
      b.schema_version = 1;
      for (const field of NEW) delete (b.stores.settings[0] as any)[field];
      b.stores.anchors = [];
      b.stores.brews = [];
      b.stores.events.splice(1);
    });
    expect(read).toMatchObject({ ok: true });
    if (!read.ok) return;
    expect(read.backup.schema_version).toBe(7);
    expect(read.backup.stores.shots).toHaveLength(2);
    expect(read.backup.stores.settings[0]).toEqual({ ...defaultSettings, basket_rated_g: 18, espresso_rpm: 1000, upkeep: { since: now.toISOString(), every: {} } });
  });
  it('does not fill gaps in a file of today\'s version', async () => {
    expect((await edit((b) => { delete (b.stores.settings[0] as any).setup_done; })).ok).toBe(false);
  });
});

describe('a backup from before brews could be logged (version 2)', () => {
  const old = (b: Backup & { stores: Record<string, any[]> }) => {
    b.schema_version = 2;
    b.stores.brews = [];
    b.stores.anchors.splice(1);
    delete (b.stores.settings[0] as any).filter_paper;
  };
  it('still imports, with the paper K uses', async () => {
    const read = await edit(old);
    expect(read).toMatchObject({ ok: true, backup: { schema_version: 7, stores: { settings: [{ filter_paper: 'hario_tabbed', basket_rated_g: 18 }], anchors: [{ id: 'a1' }] } } });
  });
  it('does not fill any other gap', async () => {
    expect((await edit((b) => { old(b); delete (b.stores.settings[0] as any).setup_done; })).ok).toBe(false);
  });
});

describe('beans that K weighed', () => {
  const weigh = (weighed: unknown) => edit((b) => { (b.stores.bags[0] as any).weighed = weighed; });
  it('are in the file', async () => {
    const weighed = { g: 0, at: now.toISOString() };
    expect(await weigh(weighed)).toMatchObject({ ok: true, backup: { stores: { bags: [{ weighed }] } } });
  });
  it.each<[string, unknown, RegExp]>([
    ['less than nothing', { g: -1, at: now.toISOString() }, /weighed/],
    ['no time', { g: 100 }, /weighed/],
    ['a time that is none', { g: 100, at: 'yesterday' }, /bags.*weighed/],
  ])('are refused with %s', async (_name, weighed, problem) => {
    const read = await weigh(weighed);
    expect(read.ok ? '' : read.problems.join(' ')).toMatch(problem);
  });
});

describe('upkeep', () => {
  it('is in the file: what K did and K\'s own intervals', async () => {
    await d.events.add({ id: 'e4', type: 'upkeep', at: now.toISOString(), detail: { job: 'brush_grinder' } });
    await changeSettings({ upkeep: { since: now.toISOString(), every: { water_filter: 6, brush_grinder: null } } }, {}, d);
    expect(await readBackup(await exported())).toMatchObject({ ok: true, backup: { stores: { settings: [{ upkeep: { every: { water_filter: 6, brush_grinder: null } } }] } } });
  });
  it('counts from the day a file of before it was saved (version 6)', async () => {
    const read = await edit((b) => { b.schema_version = 6; delete (b.stores.settings[0] as any).upkeep; });
    expect(read).toMatchObject({ ok: true, backup: { stores: { settings: [{ basket_rated_g: 18, upkeep: { since: now.toISOString(), every: {} } }] } } });
  });
  it.each<[string, unknown, RegExp]>([
    ['an interval of no days', { since: null, every: { brush_grinder: 0 } }, /every/],
    ['a start that is no time', { since: 'last week', every: {} }, /upkeep/],
  ])('refuses %s', async (_name, upkeep, problem) => {
    const read = await edit((b) => { (b.stores.settings[0] as any).upkeep = upkeep; });
    expect(read.ok ? '' : read.problems.join(' ')).toMatch(problem);
  });
  it('starts on the day the app is updated, so nothing is overdue on the first morning', async () => {
    const old = new Dexie('before-upkeep');
    old.version(2).stores({ settings: 'id', roasters: 'id, name', beans: 'id, roaster_id', bags: 'id, bean_id, status', shots: 'id, bag_id, timestamp', brews: 'id', recommendations: 'id, bag_id', anchors: 'id', events: 'id, type, at', photos: 'id' });
    const { upkeep: _u, ...row } = { ...defaultSettings, puck_screen: true };
    await old.table('settings').put(row);
    await old.table('shots').put(shot());
    old.close();
    const before = Date.now();
    const updated = new CoffeeDb('before-upkeep');
    const { puck_screen, upkeep } = await getSettings(updated);
    expect(puck_screen).toBe(true);
    expect(Date.parse(upkeep.since!)).toBeGreaterThanOrEqual(before);
    expect(await updated.shots.count()).toBe(1);
  });
  it('counts everything in an app that is new on this phone', async () => {
    expect((await getSettings(new CoffeeDb('brand-new'))).upkeep).toEqual({ since: null, every: {} });
  });
});

describe('recipes from elsewhere', () => {
  const withRecipes = (b: Backup & { stores: Record<string, any[]> }) => {
    Object.assign(b.stores.beans[0], { recipes: [espressoFound, { ...v60Found, url: 'https://example.com/kochere', page_seen: false }], recipe_in_use: { espresso: 'r1', filter: 'f1' } });
    (b.stores.shots[0] as any).recipe_id = 'r1';
    (b.stores.brews[0] as any).recipe_id = 'f1';
    (b.stores.anchors[0] as any).context.recipe_grind_steps = -1.5;
  };
  it('are in the file, with what was made with them', async () => {
    expect(await edit(withRecipes)).toMatchObject({ ok: true, backup: { stores: { beans: [{ recipes: [{ id: 'r1' }, { id: 'f1' }] }], shots: [{ recipe_id: 'r1' }, {}], brews: [{ recipe_id: 'f1' }] } } });
  });
  it('are not needed: a file from before them (version 3) still imports as it is', async () => {
    const before = JSON.parse(await exported()).stores;
    before.settings[0].upkeep.since = now.toISOString();
    expect(await edit((b) => { b.schema_version = 3; })).toMatchObject({ ok: true, backup: { schema_version: 7, stores: before } });
  });
  it.each<[string, (b: any) => void, RegExp]>([
    ['a shot of a recipe its coffee does not have', (b) => { b.stores.shots[1].recipe_id = 'gone'; }, /1 shots were pulled with a recipe that is not in the file/],
    ['a brew of a recipe its coffee does not have', (b) => { b.stores.brews[0].recipe_id = 'gone'; }, /1 brews were made with a recipe that is not in the file/],
    ['a shot pulled with a filter recipe', (b) => { b.stores.shots[1].recipe_id = 'f1'; }, /1 shots were pulled/],
    ['a recipe whose step has no time', (b) => { delete b.stores.beans[0].recipes[1].steps[0].at_s; }, /at_s/],
    ['a link that is not one', (b) => { b.stores.beans[0].recipes[0].url = 'javascript:alert(1)'; }, /url/],
  ])('refuses %s', async (_, change, problem) => {
    const r = await edit((b) => { withRecipes(b); change(b); });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems.join(' ')).toMatch(problem);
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
    ['no readable date for the backup itself', (b) => { b.exported_at = 'last week'; }, /no readable time/],
    ['a bag with no readable time', (b) => { b.stores.bags[0].created_at = 'last week'; }, /1 bags have no readable time/],
    ['a taste check with no readable time', (b) => { b.stores.settings[0].taste_calibration = { at: '', answers: [], score: 0, swapped: false }; }, /taste check has no readable time/],
    ['a basket of 0', (b) => { b.stores.settings[0].basket_rated_g = 0; }, /basket_rated_g/],
    ['an unknown filter recipe', (b) => { b.stores.settings[0].filter_recipe_id = 'moon'; }, /"moon"/],
    ['a bag without its coffee', (b) => { b.stores.beans = []; }, /1 bags point/],
    ['a shot without its recipe', (b) => { b.stores.recommendations = []; }, /2 shots point/],
    ['a brew K did not time, saved as text', (b) => { b.stores.brews[0].total_time_s = ''; }, /total_time_s/],
    ['a date that does not exist', (b) => { b.stores.bags[0].roast_date = '2026-02-31'; }, /date that does not exist/],
    ['a dose typed as text', (b) => { b.stores.shots[0].dose_g = '18'; }, /dose_g/],
    ['an empty recipe', (b) => { b.stores.recommendations[0].recommendation = {}; }, /recommendation/],
    ['a taste off the scale', (b) => { b.stores.shots[0].taste.extraction = 3; }, /taste/],
    ['a missing store', (b) => { delete b.stores.shots; }, /shots/],
    ['an anchor without its shot', (b) => { b.stores.anchors[0].shot_id = 'gone'; }, /1 grinder anchors point/],
    ['a filter anchor without its brew', (b) => { b.stores.anchors[1].brew_id = 'gone'; }, /1 grinder anchors point/],
    ['a filter anchor without its paper', (b) => { delete b.stores.anchors[1].filter_paper; }, /filter_paper/],
    ['a filter anchor with no readable time', (b) => { b.stores.anchors[1].brew_at = 'soon'; }, /anchors have no readable time/],
    ['a brew without its bag', (b) => { b.stores.brews[0].bag_id = 'gone'; }, /1 brews point/],
    ['a brew without its recipe', (b) => { b.stores.recommendations.pop(); }, /1 brews point/],
    ['a brew without a taste', (b) => { b.stores.brews[0].taste = null; }, /taste/],
    ['a brew that drained in a way the app does not know', (b) => { b.stores.brews[0].drawdown = 'sideways'; }, /drawdown/],
    ['a brew that took no time', (b) => { b.stores.brews[0].total_time_s = 0; }, /total_time_s/],
    ['a brew with no readable time', (b) => { b.stores.brews[0].timestamp = 'soon'; }, /brews have no readable time/],
    ['a paper it does not know', (b) => { b.stores.settings[0].filter_paper = 'kitchen_roll'; }, /"kitchen_roll"/],
    ['an anchor missing part of its context', (b) => { delete b.stores.anchors[0].context.rpm; }, /context/],
    ['an anchor with no readable time', (b) => { b.stores.anchors[0].shot_at = 'soon'; }, /anchors have no readable time/],
    ['an event with no readable time', (b) => { b.stores.events[0].at = ''; }, /events have no readable time/],
    ['a correction to an unknown roast level', (b) => { b.stores.roasters[0].roast_corrections = { light: 'blue' }; }, /roast_corrections/],
    ['an unknown country', (b) => { b.stores.roasters[0].market = 'XX'; }, /"XX"/],
  ])('refuses %s', async (_, change, problem) => {
    const r = await edit(change);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems.join(' ')).toMatch(problem);
  });
});

it('accepts a brew K did not time', async () => {
  expect((await edit((b) => { (b.stores.brews[0] as any).total_time_s = null; })).ok).toBe(true);
});

it('keeps a longer steep and another way of brewing', async () => {
  const plan = { ...brew().plan, steep_s: 165, technique: 'water_first' };
  expect(await edit((b) => { (b.stores.brews[0] as any).plan = plan; })).toMatchObject({ ok: true, backup: { stores: { brews: [{ plan }] } } });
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

describe('basket size the dose follows', () => {
  it.each([[18, null, 18], [null, 17, 17], [18, 17, 17], [18, 19, 18], [null, null, null]])('stamped %s and coin test %s give %s', (basket_rated_g, max_dose_passing_coin_test_g, size) => {
    expect(basketRating({ basket_rated_g, max_dose_passing_coin_test_g })).toBe(size);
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
  it('knows how long a bag had been frozen on an earlier day', () => {
    const b = bag({ freezer: [{ in: '2026-12-05', out: '2026-12-15' }, { in: '2026-12-20', out: null }] });
    expect(['2026-12-04', '2026-12-08', '2026-12-17', '2026-12-22'].map((day) => frozenDays(b, day))).toEqual([0, 3, 10, 12]);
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
