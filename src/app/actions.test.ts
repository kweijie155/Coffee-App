import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BrewPlan, Recommendation, ShotPlan } from '../engine';
import { makeBackup, restoreBackup } from '../storage/backup';
import { db, STORES } from '../storage/db';
import { saveBeansPhoto, savePhoto } from '../storage/photos';
import { bag, bean, brew, logData, roaster, shot } from '../storage/testData';
import type { Bag, Settings } from '../storage/types';
import { deleteBag, guessRoast, replaceEverything, saveNewBrew, saveNewShot, type MadeBrew, type PulledShot } from './actions';
import { answersFromBrewDraft, droppedBrewDraft, newBrewDraft, readBrewDraft, saveBrewDraft, startBrew, stopBrew, typeBrew } from './brewDraft';
import { buildFilterLog, filterAnchorFrom } from './filterLearning';
import { anchorFrom } from './learning';
import { answersFromDraft, dropDraft, droppedDraft, newShotDraft, readDraft, saveDraft, startShot, stopShot, typeShot } from './shotDraft';

const START = Date.parse('2026-12-22T00:30:00.000Z');
const X: Settings = { ...logData().settings, basket_id: 'basket-x', basket_rated_g: 18, puck_screen: false, storage_temp_c: 24, filter_paper: 'hario_tabbed' };
const Y: Settings = { ...X, basket_id: 'basket-y', basket_rated_g: 20, puck_screen: true, storage_temp_c: 30, filter_paper: 'cafec_t90', espresso_rpm: 900 };
const before = bag({ status: 'active', open_date: '2026-12-10', freezer: [] });
const after = bag({ status: 'frozen', open_date: '2026-12-20', freezer: [{ in: '2026-12-22', out: null }] });
const recommendation = { created_at: new Date(START).toISOString(), days_off_roast: 21, espresso: { feed_method: 'slow', grind_rpm: 1000 }, filter: { grind_rpm: 1100 } } as Recommendation;

// The drafts as Dial in makes them.
const shotDraft = (b: Bag, s: Settings) => newShotDraft(b, s, { drink: 'straight', plan: shot().plan as ShotPlan, yield_range_g: [43, 47], time_window_s: [29, 34], recommendation });
const brewDraft = (b: Bag, s: Settings) => newBrewDraft(b, s, 'hario_switch', { recipe_id: 'hoffmann_switch', plan: brew().plan as BrewPlan, recommendation });
const HOURS = 3_600_000;
const log = (b: Bag, s: Settings) => logData({ settings: s, bags: [b] });

const pulled: PulledShot = {
  dose_g: 18.3, yield_g: 45, time_s: 28, first_drip_s: null, grind_setting: 1.6, grind_rpm: 1050, timer_source: 'app', feed_method: 'slow', tca_preset: 3, flush_level: 'hot', flush_s: 0,
  drink_type: 'straight', notes: '', taste: { extraction: 0, strength: 0, flags: [], tasted_in: 'straight' }, spurts: false, uneven_side: false, channeling_seen: false,
};
const made: MadeBrew = { dose_g: 15, water_g: 240, water_temp_c: 92, grind_setting: 9, total_time_s: null, drawdown: 'normal', notes: '', taste: { extraction: 0, strength: 0, flags: [] } };

beforeEach(async () => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  for (const s of STORES) await db.table(s).clear();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('a shot saved after the settings changed', () => {
  const ORIGINAL = { basket_id: 'basket-x', basket_rated_g: 18, puck_prep: [], storage_temp_c: 24, bean_state: 'room', frozen: false, open_date: '2026-12-10' };
  it('keeps the gear, the beans and the time it was pulled with', async () => {
    const d = stopShot(startShot(shotDraft(before, X), START + 60_000), START + 88_000);
    await saveNewShot(d, pulled, log(after, Y));
    const [saved] = await db.shots.toArray();
    expect(saved).toMatchObject({ ...ORIGINAL, timestamp: new Date(START + 60_000).toISOString(), days_off_roast: 21 });
    expect(saved).toMatchObject({ dose_g: 18.3, grind_setting: 1.6, grind_rpm: 1050, first_drip_s: null }); // as K typed them
    expect(anchorFrom(saved, log(after, Y), 'a', new Date(START)).context).toMatchObject({ basket_id: 'basket-x', puck_screen: false, frozen: false });
  });
  it('remembers the recipe from elsewhere it was pulled with, and says nothing about the app\'s own', async () => {
    await saveNewShot(newShotDraft(before, X, { ...shotDraft(before, X), recipe_id: 'r1' }), pulled, log(before, X));
    await saveNewShot(shotDraft(before, X), pulled, log(before, X));
    const saved = await db.shots.toArray();
    expect(saved.map((s) => s.recipe_id).sort()).toEqual(['r1', undefined]);
    expect(saved.filter((s) => 'recipe_id' in s)).toHaveLength(1);
  });
  it('uses the new ones when it was started after the change', async () => {
    await saveNewShot(shotDraft(after, Y), pulled, log(after, Y));
    expect((await db.shots.toArray())[0]).toMatchObject({ basket_id: 'basket-y', basket_rated_g: 20, puck_prep: ['puck_screen'], storage_temp_c: 30, bean_state: 'frozen', frozen: true });
  });
  it('is dated by when it was started when K typed the time, so it stays before the change', async () => {
    await saveNewShot(typeShot(shotDraft(before, X), START + 60_000), pulled, log(after, Y));
    expect((await db.shots.toArray())[0].timestamp).toBe(new Date(START + 60_000).toISOString());
  });
  it('is dated by when K chose to type it, not by a timer left open since the day before', async () => {
    await saveNewShot(typeShot(shotDraft(before, X), START + 24 * HOURS), pulled, log(before, X));
    await saveNewBrew(typeBrew(brewDraft(before, X), START + 24 * HOURS), made, log(before, X));
    const next = new Date(START + 24 * HOURS).toISOString();
    expect([(await db.shots.toArray())[0].timestamp, (await db.brews.toArray())[0].timestamp]).toEqual([next, next]);
  });
  it('counts the warm-up and the shots before it from when it was pulled', async () => {
    const at = (minutes: number) => new Date(START + minutes * 60_000).toISOString();
    const data = logData({ settings: X, bags: [before], shots: [shot({ id: 'first', timestamp: at(-10) }), shot({ id: 'later', timestamp: at(20) })], events: [{ id: 'on', type: 'machine_on', at: at(-40) }] });
    vi.useFakeTimers({ now: START + 5 * HOURS, toFake: ['Date'] });
    await saveNewShot(stopShot(startShot(shotDraft(before, X), START), START + 28_000), pulled, data);
    vi.useRealTimers();
    expect((await db.shots.toArray())[0]).toMatchObject({ warmup_minutes: 40, idle_minutes_before_shot: 10, session_shot_index: 2 });
  });
  it('typed on an older version of the app is dated by its recipe', async () => {
    const { gear: _g, ...old } = shotDraft(before, X);
    const { gear: _h, ...oldBrew } = brewDraft(before, X);
    await saveNewShot(old, pulled, log(before, X));
    await saveNewBrew(oldBrew, made, log(before, X));
    expect([(await db.shots.toArray())[0].timestamp, (await db.brews.toArray())[0].timestamp]).toEqual([recommendation.created_at, recommendation.created_at]);
  });
  it('from an older version of the app falls back on the settings now', async () => {
    const { gear: _g, ...old } = stopShot(startShot(shotDraft(before, X), START), START + 28_000);
    await saveNewShot(old, pulled, log(after, Y));
    expect((await db.shots.toArray())[0]).toMatchObject({ basket_id: 'basket-y', timestamp: new Date(START).toISOString() });
  });
  it('fills the form with how it was fed and the RPM then', () => {
    expect(answersFromDraft(shotDraft(before, X))).toMatchObject({ feed_method: 'slow', grind_rpm: '1000' });
  });
});

describe('a brew saved after the settings changed', () => {
  it('keeps the paper and the beans it was made with, so it teaches that paper', async () => {
    const d = stopBrew(startBrew(brewDraft(before, X), START), START + 212_000);
    await saveNewBrew(d, { ...made, total_time_s: 212 }, log(after, Y));
    const [saved] = await db.brews.toArray();
    expect(saved).toMatchObject({ filter_paper: 'hario_tabbed', brewer: 'hario_switch', storage_temp_c: 24, bean_state: 'room', frozen: false, open_date: '2026-12-10', timestamp: new Date(START).toISOString() });
    expect(filterAnchorFrom(saved, log(after, Y), 'a', new Date(START))).toMatchObject({ filter_paper: 'hario_tabbed' });
    expect([...buildFilterLog(logData({ settings: Y, bags: [after], brews: [saved] })).logs.keys()]).toEqual([expect.stringContaining('hario_tabbed')]);
  });
  it('can be saved without a time', async () => {
    await saveNewBrew(brewDraft(before, X), made, log(before, X));
    expect((await db.brews.toArray())[0]).toMatchObject({ total_time_s: null, timestamp: new Date(START).toISOString() });
    expect(answersFromBrewDraft(brewDraft(before, X)).grind_rpm).toBe('1100');
  });
});

describe('a save that fails', () => {
  it('leaves nothing half saved, keeps the draft, and works once on the next try', async () => {
    const [s, b] = [shotDraft(before, X), brewDraft(before, X)];
    saveDraft(s);
    saveBrewDraft(b);
    vi.spyOn(db.shots, 'add').mockRejectedValueOnce(new Error('full'));
    vi.spyOn(db.brews, 'add').mockRejectedValueOnce(new Error('full'));
    await expect(saveNewShot(s, pulled, log(before, X))).rejects.toThrow('full');
    await expect(saveNewBrew(b, made, log(before, X))).rejects.toThrow('full');
    expect([await db.shots.count(), await db.brews.count(), await db.recommendations.count()]).toEqual([0, 0, 0]);
    expect([readDraft([before]), readBrewDraft([before])]).toEqual([s, b]);
    await saveNewShot(s, pulled, log(before, X));
    await saveNewBrew(b, made, log(before, X));
    expect([await db.shots.count(), await db.brews.count(), await db.recommendations.count()]).toEqual([1, 1, 2]);
    expect([readDraft([before]), readBrewDraft([before])]).toEqual([null, null]);
  });
});

describe('importing a backup over an unsaved shot and brew', () => {
  const NOW = new Date('2026-12-22T09:00:00.000Z');
  beforeEach(async () => {
    await db.roasters.put(roaster);
    await db.beans.put(bean());
    await db.bags.put(before);
  });
  it('drops them, because they belong to the log that was replaced', async () => {
    const backup = await makeBackup(NOW);
    saveDraft(shotDraft(before, X));
    saveBrewDraft(brewDraft(before, X));
    await restoreBackup(backup); // the same bag is in the file, so nothing else would drop them
    expect(readDraft([before])).not.toBeNull();
    await replaceEverything(backup);
    expect([readDraft([before]), readBrewDraft([before])]).toEqual([null, null]);
  });
  it('also forgets the one K cancelled just before', async () => {
    const backup = await makeBackup(NOW);
    dropDraft(shotDraft(before, X));
    await replaceEverything(backup);
    expect([droppedDraft(), droppedBrewDraft()]).toEqual([null, null]);
  });
  it('leaves them and the log alone when it fails', async () => {
    const backup = await makeBackup(NOW);
    backup.stores.bags = [before, before]; // the same id twice
    await db.beans.put(bean({ id: 'newer' }));
    saveDraft(shotDraft(before, X));
    await expect(replaceEverything(backup)).rejects.toThrow();
    expect(readDraft([before])).not.toBeNull();
    expect(await db.beans.count()).toBe(2);
  });
});

describe('another guess at the roast level', () => {
  it('changes the level, stays a guess, and takes the anchors along', async () => {
    const guessed = bean({ roast_class_resolved: 'medium', roast_class_confidence: 0.5 });
    const pulledHere = shot({ taste: { extraction: 0, strength: 0, flags: [], tasted_in: 'straight' } });
    const known = logData({ beans: [guessed], bags: [bag()], shots: [pulledHere] });
    const anchor = anchorFrom(pulledHere, known, 'a1', new Date(START));
    await db.beans.put(guessed);
    await db.anchors.put(anchor);
    await guessRoast({ ...known, anchors: [anchor] }, guessed, 'dark');
    const now = (await db.beans.get('b1'))!;
    expect(now).toEqual({ ...guessed, roast_class_resolved: 'dark' });
    const [moved] = await db.anchors.toArray();
    expect(moved).toEqual(anchorFrom(pulledHere, { ...known, beans: new Map([[now.id, now]]) }, 'a1', new Date(START)));
    expect(moved).not.toEqual(anchor);
  });
});

describe('deleting a bag that was added by mistake', () => {
  const counts = async () => Promise.all([db.bags, db.beans, db.photos, db.roasters].map((t) => t.count()));
  beforeEach(async () => {
    await db.roasters.put(roaster);
    await db.beans.put(bean());
    await db.bags.put(bag());
    await savePhoto('b1', { image: 'data:image/jpeg;base64,AAAA', colour: null }, new Date(START));
    await saveBeansPhoto('b1', { image: 'data:image/jpeg;base64,BBBB', light: 30, part: null }, new Date(START));
  });
  it('takes the coffee with it, its photos, and a roaster nothing else is from', async () => {
    await deleteBag(bag());
    expect(await counts()).toEqual([0, 0, 0, 0]);
  });
  it('leaves a roaster that another coffee is from', async () => {
    await db.beans.put(bean({ id: 'other' }));
    await deleteBag(bag());
    expect(await counts()).toEqual([0, 1, 0, 1]);
  });
  it('leaves the coffee and its photos when there is another bag of it', async () => {
    await db.bags.put(bag({ id: 'second' }));
    await deleteBag(bag());
    expect(await counts()).toEqual([1, 1, 2, 1]);
    expect((await db.bags.toArray())[0].id).toBe('second');
  });
  it('is not done when a shot or a brew was made with it', async () => {
    await db.shots.put(shot());
    await expect(deleteBag(bag())).rejects.toThrow();
    await db.shots.clear();
    await db.brews.put(brew());
    await expect(deleteBag(bag())).rejects.toThrow();
    expect(await counts()).toEqual([1, 1, 2, 1]);
  });
});
