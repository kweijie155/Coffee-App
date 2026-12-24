// Recipes from elsewhere: which one a coffee uses, and what its shots and brews
// teach the app (07, "Recipes from elsewhere").
import { afterEach, describe, expect, it, vi } from 'vitest';
import { espressoSource, shiftWindow, timeWindow, type FoundRecipe } from '../engine';
import { espressoFound, switchFound, v60Found } from '../engine/testRecipes';
import { parseRecipes } from '../parser/recipe';
import { bag, bean, brew, logData, shot } from '../storage/testData';
import type { Bag, Bean, Brew, Shot } from '../storage/types';
import { comparedWithLast } from './compare';
import { saveBrewDraft, type BrewDraft } from './brewDraft';
import { forgetDrafts } from './draft';
import { currentBrewLog, filterAnchorFrom, normalised } from './filterLearning';
import { activeAnchor, anchorFrom, buildLog, currentLog, learnFor, logOf, recipeFor } from './learning';
import type { LogData } from './log';
import { nextBrew, nextShot } from './plan';
import { dropDraft, saveDraft, type ShotDraft } from './shotDraft';
import { addRecipes, isUsed, recipeInUse, startsFromBag, usingRecipe, withBagRecipes, withoutRecipe, withRecipe } from './recipes';

afterEach(() => vi.unstubAllGlobals());

const NOW = new Date('2026-12-22T09:30:00Z');
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();
// A medium washed coffee grown at medium altitude has no offsets of its own.
const medium = (c: Partial<Bean> = {}) => bean({ roast_class_resolved: 'medium', origin_country: 'Brazil', altitude_masl: { min: 1300, max: 1500, defaulted_from_origin: false }, ...c });
const fresh = (c: Partial<Bag> = {}) => bag({ roast_date: '2026-12-12', ...c });
const data = (c: Parameters<typeof logData>[0] = {}): LogData => {
  const d = logData({ beans: [medium()], bags: [fresh()], ...c });
  return { ...d, settings: { ...d.settings, storage_temp_c: 21 } };
};
const today = (d: LogData, of: Bag = d.bags[0]) => {
  const log = buildLog(d);
  const b = d.beans.get(of.bean_id)!;
  const { rec, learning, filter } = recipeFor(log, of, b, NOW);
  return { log, rec, learning, shot: nextShot(rec, learning, 'straight', b.roast_class_resolved, 45, null, 18), brew: nextBrew(rec, filter) };
};

// 18 g to 40 g in 33 s: the usual time for that is 29.5 s, so it runs 4 s longer
// and wants a finer grind.
const slow: FoundRecipe = { ...espressoFound, id: 'slow', out_g: 40, time_s: [32, 35] };
const { grind_steps: STEPS, window_shift_s: SHIFT } = espressoSource(slow);
const quick: FoundRecipe = { ...espressoFound, id: 'quick', out_g: 36, time_s: [24, 25] };
const withSlow = (c: Partial<Bean> = {}) => medium({ recipes: [slow, quick], recipe_in_use: { espresso: 'slow' }, ...c });

const plan = { dose_g: 18, yield_g: 40, grind_setting: 1.5, tca_preset: 2, flush_level: 'standard' as const };
const pulled = (id: string, h: number, extraction: number, c: Partial<Shot> = {}): Shot =>
  shot({ id, timestamp: hoursAgo(h), plan, ...plan, time_s: 33, session_shot_index: 2, grind_rpm: 1000, recipe_id: 'slow', taste: { extraction, strength: 0, flags: [], tasted_in: 'straight' }, ...c });

describe('the recipe a coffee uses', () => {
  it('is the one K picked, or none', () => {
    expect(recipeInUse(withSlow(), 'espresso')).toBe(slow);
    expect(recipeInUse(withSlow(), 'filter')).toBeNull();
    expect(recipeInUse(medium(), 'espresso')).toBeNull();
    // A name for one that isn't there means the app's own.
    expect(recipeInUse(withSlow({ recipe_in_use: { espresso: 'gone' } }), 'espresso')).toBeNull();
  });
  it('is added and put to use', () => {
    const b = withRecipe(medium(), slow);
    expect(b).toMatchObject({ recipes: [slow], recipe_in_use: { espresso: 'slow' } });
    const both = withRecipe(b, v60Found);
    expect(both).toMatchObject({ recipes: [slow, v60Found], recipe_in_use: { espresso: 'slow', filter: 'f1' } });
    expect(withRecipe(both, quick, false).recipe_in_use).toEqual({ espresso: 'slow', filter: 'f1' });
  });
  it('goes back to the app\'s own', () => {
    expect(usingRecipe(withSlow(), 'espresso', null).recipe_in_use).toEqual({});
    expect(usingRecipe(withSlow(), 'espresso', 'quick').recipe_in_use).toEqual({ espresso: 'quick' });
  });
  it('is not used any more once it is removed', () => {
    expect(withoutRecipe(withSlow(), 'slow')).toMatchObject({ recipes: [quick], recipe_in_use: {} });
    expect(withoutRecipe(withSlow(), 'quick')).toMatchObject({ recipes: [slow], recipe_in_use: { espresso: 'slow' } });
  });
});

describe('an espresso recipe from elsewhere', () => {
  it('shapes the first shot, with its ratio, time and grind', () => {
    const { shot: next, rec } = today(data({ beans: [withSlow()] }));
    expect(next.plan).toMatchObject({ dose_g: 18, yield_g: 40, tca_preset: 2 });
    expect(next.time_window_s).toEqual(shiftWindow(timeWindow(18, 40), SHIFT));
    expect(rec.espresso.grind_offset_steps).toBe(STEPS);
    expect(STEPS).toBeLessThan(-1);
  });
  it('is only for the coffee K picked it for', () => {
    const d = data({ beans: [withSlow(), medium({ id: 'b2' })], bags: [fresh(), fresh({ id: 'g2', bean_id: 'b2' })] });
    expect(today(d, d.bags[1]).shot.plan.yield_g).toBe(36);
  });
  it('has its own log, and going back continues the other one', () => {
    const shots = [pulled('own', 5, -1, { recipe_id: undefined, yield_g: 36, time_s: 22, grind_setting: 1.8 }), pulled('s1', 3, -1, { time_s: 27 })];
    const d = data({ beans: [withSlow()], shots });
    expect(currentLog(buildLog(d), 'g1').shots.map((s) => s.id)).toEqual(['s1']);
    // 27 s is right for the app's own recipe and too fast for this one.
    expect(today(d).shot.after).toMatchObject({ rule_id: 'fast_sour', time_window_s: shiftWindow(timeWindow(18, 40), SHIFT) });
    const back = data({ beans: [withSlow({ recipe_in_use: {} })], shots });
    expect(currentLog(buildLog(back), 'g1').shots.map((s) => s.id)).toEqual(['own']);
    expect(logOf(buildLog(back), shots[1]).shots.map((s) => s.id)).toEqual(['s1']);
  });
  it('says where the time comes from only once a shot tasted right', () => {
    const before = today(data({ beans: [withSlow()], shots: [pulled('s1', 3, -1)] }));
    expect(before.learning.learned.window_shift).toBeUndefined();
    const after = today(data({ beans: [withSlow()], shots: [pulled('s1', 3, 0, { time_s: 29.5 })] }));
    // 29.5 s is the app's own time for this yield, so the recipe's no longer counts.
    expect(after.learning.learned.window_shift).toEqual({ seconds: 0, from: 'from 1 balanced shot of this bag' });
    expect(after.shot.time_window_s).toEqual(timeWindow(18, 40));
  });
  it('leaves its own grind steps out of what the bag teaches', () => {
    const d = data({ beans: [withSlow()], shots: [pulled('s1', 3, 0)] });
    // Balanced at 1.5 with this recipe, so the app's own starts coarser by its steps.
    const own = data({ beans: [withSlow({ recipe_in_use: {} })], shots: d.shots });
    expect(today(own).rec.espresso.grind_offset_steps).toBeCloseTo(-3 - STEPS, 2);
    expect(today(d).rec.espresso.grind_offset_steps).toBeCloseTo(-3, 2);
    expect(today(d).shot).toMatchObject({ headline: 'Dialed in: repeat this', plan: { grind_setting: 1.5 } });
  });
  it('and out of what other coffees start from', () => {
    const d = data({ beans: [withSlow(), medium({ id: 'b2' })], bags: [fresh(), fresh({ id: 'g2', bean_id: 'b2' })], shots: [pulled('s1', 3, 0)] });
    const { learned } = learnFor(buildLog(d), d.bags[1], d.beans.get('b2')!, NOW);
    expect(learned.grind_offset).toMatchObject({ source: 'similar_coffee' });
    expect(learned.grind_offset!.steps).toBeCloseTo(-3 - STEPS, 2);
  });
  it('says nothing about the ratio K likes in other coffees', () => {
    const shots = [1, 2, 3].map((h) => pulled(`s${h}`, h, 0));
    const of = (d: LogData) => learnFor(buildLog(d), d.bags[1], d.beans.get('b2')!, NOW).learned.ratio;
    const setup = { beans: [withSlow(), medium({ id: 'b2' })], bags: [fresh(), fresh({ id: 'g2', bean_id: 'b2' })] };
    expect(of(data({ ...setup, shots }))).toBeUndefined();
    expect(of(data({ ...setup, shots: shots.map(({ recipe_id: _, ...s }) => s) }))).toBeDefined();
  });
  it('keeps its grind steps in the anchor, so the next coffee starts right', () => {
    const d = data({ beans: [withSlow(), medium({ id: 'b2' })], bags: [fresh(), fresh({ id: 'g2', bean_id: 'b2' })], shots: [pulled('s1', 3, 0)] });
    const anchor = anchorFrom(d.shots[0], d, 'a1', NOW);
    expect(anchor).toMatchObject({ setting: 1.5, context: { recipe_grind_steps: STEPS } });
    const anchored = { ...d, anchors: [anchor] };
    expect(activeAnchor(buildLog(anchored), 'slow')).toBe(anchor);
    // The other coffee, without a recipe from elsewhere: 1.5 without those steps.
    expect(today(anchored, d.bags[1]).rec.espresso.grind_setting).toBeCloseTo(1.5 - STEPS * 0.1, 1);
    expect(anchorFrom({ ...d.shots[0], recipe_id: undefined }, d, 'a2', NOW).context).not.toHaveProperty('recipe_grind_steps');
  });
  it('is the reason for another grind than the last shot\'s', () => {
    const d = data({ beans: [withSlow()], shots: [pulled('own', 5, 0, { recipe_id: undefined, yield_g: 36, plan: { ...plan, yield_g: 36, grind_setting: 1.8 }, time_s: 27.5, grind_setting: 1.8 })] });
    const { log, rec, learning } = today(d);
    expect(comparedWithLast(log, 'espresso', rec, learning.learned, d.bags[0], d.beans.get('b1')!, NOW)).toMatchObject({ why: 'Another recipe than your last espresso\'s.' });
  });
});

describe('a filter recipe from elsewhere', () => {
  const brewed = (id: string, h: number, extraction: number, c: Partial<Brew> = {}): Brew => {
    const p = { dose_g: 15, water_g: 250, water_temp_c: 94, grind_setting: 8.85 };
    return brew({ id, timestamp: hoursAgo(h), plan: p, ...p, recipe_id: 'f1', taste: { extraction, strength: 0, flags: [] }, ...c });
  };
  const withV60 = (c: Partial<Bean> = {}) => medium({ recipes: [v60Found, switchFound], recipe_in_use: { filter: 'f1' }, ...c });

  it('shapes the first brew of that coffee only', () => {
    const d = data({ beans: [withV60(), medium({ id: 'b2' })], bags: [fresh(), fresh({ id: 'g2', bean_id: 'b2' })] });
    expect(today(d).rec.filter).toMatchObject({ recipe_id: 'f1', water_temp_c: 94, grind_setting: 8.85, target_total: '2:45-3:15' });
    expect(today(d, d.bags[1]).rec.filter.recipe_id).toBe('hoffmann_switch');
  });
  it('has its own log, and its own time and pours in it', () => {
    const brews = [brewed('own', 5, -1, { recipe_id: 'hoffmann_switch', grind_setting: 9.5 }), brewed('w1', 3, -1, { drawdown: 'fast', total_time_s: 150 })];
    const d = data({ beans: [withV60()], brews });
    expect(today(d).brew).toMatchObject({ headline: 'Grind 5 steps finer', plan: { grind_setting: 8.35 } });
    const back = data({ beans: [withV60({ recipe_in_use: {} })], brews });
    expect(currentBrewLog(buildLog(back).filter, 'g1').brews.map((b) => b.id)).toEqual(['own']);
  });
  it('starts another bag of the coffee from its last balanced brew', () => {
    const d = data({ beans: [withV60()], bags: [fresh({ id: 'g2' }), fresh()], brews: [brewed('w1', 3, 0, { grind_setting: 8.6 })] });
    expect(today(d).brew).toMatchObject({ headline: 'Start with your last recipe', plan: { grind_setting: 8.6 } });
    expect(today({ ...d, beans: new Map([['b1', withV60({ recipe_in_use: {} })]]) }).brew.headline).toBeNull();
  });
  it('gives an anchor that other coffees can use', () => {
    const d = data({ beans: [withV60(), medium({ id: 'b2' })], bags: [fresh(), fresh({ id: 'g2', bean_id: 'b2' })], brews: [brewed('w1', 3, 0)] });
    const anchor = filterAnchorFrom(d.brews[0], d, 'a1', NOW);
    const { log } = today(d);
    // 8.85 was halfway between the app's own 9.0 and their 8.7.
    expect(normalised(anchor, log.rules)).toBe(9);
    expect(today({ ...d, filterAnchors: [anchor] }, d.bags[1]).rec.filter).toMatchObject({ grind_setting: 9.5, uncalibrated: false });
  });
  it('is the reason for another grind than the last brew\'s', () => {
    const d = data({ beans: [withV60()], brews: [brewed('own', 5, 0, { recipe_id: 'hoffmann_switch', grind_setting: 9.5 })] });
    const { log, rec } = today(d);
    expect(comparedWithLast(log, 'filter', rec, {}, d.bags[0], d.beans.get('b1')!, NOW)).toEqual({ title: 'Start 6.5 steps finer', why: 'Another recipe than your last brew\'s.' });
  });
});

const strip = ({ id: _, added_at: __, ...rest }: FoundRecipe) => rest;

describe('recipes K adds', () => {
  it('get an id and a date, and are not in use yet', () => {
    const { bean: b, added } = addRecipes(medium(), [strip(espressoFound), strip(v60Found)], NOW);
    expect(added).toHaveLength(2);
    expect(b.recipes).toEqual(added);
    expect(added[0]).toMatchObject({ by: 'Paper Boat Roasters', added_at: NOW.toISOString() });
    expect(new Set(added.map((r) => r.id)).size).toBe(2);
    expect(b.recipe_in_use).toBeUndefined();
  });
  it('are not added twice', () => {
    const { bean: b } = addRecipes(medium(), [strip(espressoFound), strip(espressoFound)], NOW);
    expect(b.recipes).toHaveLength(1);
    expect(addRecipes(b, [strip(espressoFound), { ...strip(espressoFound), out_g: 40 }], NOW).added).toHaveLength(1);
    expect(addRecipes(b, [{ ...strip(espressoFound), page_seen: false }], NOW).added).toEqual([]);
  });
  it('can be removed until something was made with them', () => {
    const data = logData({ shots: [shot({ recipe_id: 'r1' })], brews: [brew({ recipe_id: 'f1' })] });
    expect(['r1', 'f1', 's1'].map((id) => isUsed(id, data))).toEqual([true, true, false]);
  });
  it('can\'t be removed under an unsaved shot or brew, nor one that K may bring back', () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    const [aShot, aBrew] = [{ bag_id: 'g1', recipe_id: 'r1' } as ShotDraft, { bag_id: 'g1', recipe_id: 'f1' } as BrewDraft];
    const used = () => ['r1', 'f1', 's1'].filter((id) => isUsed(id, logData()));
    saveDraft(aShot);
    saveBrewDraft(aBrew);
    expect(used()).toEqual(['r1', 'f1']);
    dropDraft(aShot);
    expect(used()).toEqual(['r1', 'f1']);
    saveBrewDraft(null);
    forgetDrafts();
    expect(used()).toEqual([]);
  });
});

describe('the recipe printed on the bag', () => {
  const TEXT = 'Espresso: 18 g in, 42 g out, 28-32 s, 93 °C\nFilter: 15 g, 250 g, 94 °C, 2:45-3:15';
  const read = parseRecipes(TEXT);
  const opts = { by: 'Harbour Coffee', start: null, used: () => false, now: NOW };
  const [esp, fil] = withBagRecipes(medium(), read, opts).recipes!;

  it('is what the coffee starts from', () => {
    const b = withBagRecipes(medium(), read, opts);
    expect(b.recipes).toMatchObject([{ kind: 'espresso', by: 'Harbour Coffee', fit: 'this_coffee', on_bag: true, dose_g: 18, out_g: 42 }, { kind: 'filter', on_bag: true }]);
    expect(b.recipe_in_use).toEqual({ espresso: b.recipes![0].id, filter: b.recipes![1].id });
  });
  it('is only kept when K says so', () => {
    const b = withBagRecipes(medium(), read, { ...opts, start: false });
    expect(b.recipes).toHaveLength(2);
    expect(b.recipe_in_use ?? {}).toEqual({});
  });
  const saved = medium({ recipes: [esp, fil, v60Found], recipe_in_use: { espresso: esp.id, filter: 'f1' } });
  it('stays as it is while its text says the same', () => {
    expect(withBagRecipes(saved, read, opts)).toEqual(saved);
    // The roaster's name is no part of the text.
    expect(withBagRecipes(saved, read, { ...opts, by: 'Harbour Coffee Roasters' }).recipes!.map((r) => r.id)).toEqual([esp.id, fil.id, 'f1']);
    expect(withBagRecipes(saved, read, { ...opts, start: true }).recipe_in_use).toEqual({ espresso: esp.id, filter: fil.id });
    expect(withBagRecipes(saved, read, { ...opts, start: false }).recipe_in_use).toEqual({ filter: 'f1' });
  });
  it('follows its text', () => {
    const corrected = parseRecipes(TEXT.replace('42 g', '40 g'));
    const b = withBagRecipes(saved, corrected, opts);
    expect(b.recipes!.map((r) => [r.kind, r.out_g, r.on_bag])).toEqual([['filter', 250, true], ['filter', 250, undefined], ['espresso', 40, true]]);
    expect(b.recipe_in_use).toEqual({ espresso: b.recipes![2].id, filter: 'f1' });
    const gone = withBagRecipes(saved, [], opts);
    expect(gone).toMatchObject({ recipes: [v60Found], recipe_in_use: { filter: 'f1' } });
  });
  it('that something was made with stays in the list', () => {
    const b = withBagRecipes(saved, parseRecipes(TEXT.replace('42 g', '40 g')), { ...opts, used: (id) => id === esp.id });
    expect(b.recipes!.map((r) => [r.out_g, r.on_bag])).toEqual([[42, undefined], [250, true], [250, undefined], [40, true]]);
  });
  it('is what a new coffee starts from, and a saved one keeps what it had', () => {
    expect(startsFromBag(null, read, false)).toBe(true);
    expect(startsFromBag(saved, read, true)).toBe(true);
    expect(startsFromBag(medium({ recipes: [esp, fil] }), read, true)).toBe(false);
    // Another text for the one in use.
    expect(startsFromBag(saved, parseRecipes(TEXT.replace('42 g', '40 g')), false)).toBe(true);
  });
  it('is never put to use unasked when its text was only a note until now', () => {
    const old = medium({ roaster_recipe: TEXT });
    expect(startsFromBag(old, read, true)).toBe(false);
    // K changes the text, so it's about this recipe now.
    expect(startsFromBag(old, read, false)).toBe(true);
  });
});
