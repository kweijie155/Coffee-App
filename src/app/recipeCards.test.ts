// What the Recipes screen shows and saves (SPEC 4.8).
import { describe, expect, it } from 'vitest';
import type { FoundRecipe } from '../engine';
import { espressoFound, hybridFound, switchFound, v60Found } from '../engine/testRecipes';
import { parseRecipes } from '../parser/recipe';
import { bag, bean, brew, logData, shot } from '../storage/testData';
import type { Bean } from '../storage/types';
import { filterAnchorFrom } from './filterLearning';
import { buildLog } from './learning';
import { sideBySide } from './recipeCards';
import { addRecipes, isUsed, withBagRecipes } from './recipes';

const NOW = new Date('2026-12-22T09:30:00Z');
const medium = (c: Partial<Bean> = {}) => bean({ roast_class_resolved: 'medium', origin_country: 'Brazil', altitude_masl: { min: 1300, max: 1500, defaulted_from_origin: false }, ...c });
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
  });
  it('can be removed until something was made with them', () => {
    const data = logData({ shots: [shot({ recipe_id: 'r1' })], brews: [brew({ recipe_id: 'f1' })] });
    expect(['r1', 'f1', 's1'].map((id) => isUsed(id, data))).toEqual([true, true, false]);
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
});

describe('theirs next to yours', () => {
  const view = (recipe: FoundRecipe, c: Partial<Bean> = {}) => {
    const b = medium({ recipes: [recipe], ...c });
    const d = logData({ beans: [b], bags: [bag({ roast_date: '2026-12-12' })] });
    return sideBySide(recipe, buildLog({ ...d, settings: { ...d.settings, storage_temp_c: 21 } }), d.bags[0], b, NOW);
  };
  const row = (v: ReturnType<typeof view>, name: string) => v.rows.find((r) => r.name === name)!;

  it('shows an espresso recipe on this gear, without putting it to use', () => {
    // 42 g usually takes 28-33 s. Theirs is 4 s longer, which is 1.2 steps finer
    // than the default anchor of 1.80.
    const v = view({ ...espressoFound, time_s: [32, 36], grinder: 'EK43', grind: '2.5' });
    expect(v.rows.map((r) => [r.name, r.theirs, r.yours])).toEqual([
      ['Dose', '18 g', '18.0 g'], ['Yield', '42 g', '42 g'], ['Time', '32-36 s', '32-37 s'], ['Temperature', '93 °C', 'Preset 2'], ['Grinder', 'EK43, 2.5', '1.70'],
    ]);
    expect(v.why.join(' ')).toMatch(/4 s longer than usual.*about 1.2 steps finer/);
    expect(v.dial).toBeNull();
    expect(v.why.join(' ')).toMatch(/one click can change a shot/i);
  });
  it('says when the basket decides the dose', () => {
    const v = view({ ...espressoFound, dose_g: 22, out_g: 44 });
    expect(row(v, 'Dose')).toMatchObject({ theirs: '22 g', yours: '18.0 g' });
    expect(row(v, 'Yield').yours).toBe('36 g');
    expect(v.why[0]).toMatch(/22 g doesn't fit your basket.*same ratio, 1:2/);
  });
  it('says what the app does with a very long shot, and with a time from the first drip', () => {
    expect(view({ ...espressoFound, time_s: [45, 50] }).why.join(' ')).toMatch(/longer than usual.*by 5 s, the most the app allows/);
    const drip = view({ ...espressoFound, time_s: [22, 26], from_first_drip: true });
    expect(row(drip, 'Time').theirs).toBe('22-26 s from the first drip');
    expect(drip.why.join(' ')).toMatch(/first drip.*adds 7 s/);
  });
  it('says so when their ratio is not used', () => {
    const v = view({ ...espressoFound, out_g: 90 });
    expect(row(v, 'Yield')).toMatchObject({ theirs: '90 g', yours: '58 g' });
    expect(v.why.join(' ')).toMatch(/1:5, is outside.*1:3.2/);
  });
  it('leaves out what they do not say', () => {
    const v = view({ ...espressoFound, dose_g: null, out_g: null, ratio: 2, temp_c: null });
    expect(row(v, 'Dose').theirs).toBeNull();
    expect(row(v, 'Yield').theirs).toBe('1:2');
    expect(row(v, 'Temperature').theirs).toBeNull();
    expect(row(v, 'Grinder').theirs).toBeNull();
    expect(v.why.at(-1)).toMatch(/What they don't say/);
    expect(view({ ...espressoFound, time_s: [28, 32] }).why.join(' ')).not.toMatch(/What they don't say/);
  });
  it('shows the app\'s own recipe the same way, whatever is in use', () => {
    const b = medium({ recipes: [espressoFound], recipe_in_use: { espresso: 'r1' } });
    const d = logData({ beans: [b], bags: [bag({ roast_date: '2026-12-12' })] });
    const own = sideBySide(null, buildLog(d), d.bags[0], b, NOW, 'espresso');
    expect(own.rows.map((r) => [r.name, r.theirs, r.yours]).slice(0, 2)).toEqual([['Dose', null, '18.0 g'], ['Yield', null, '36 g']]);
    expect(own).toMatchObject({ why: [], dial: null, uncalibrated: true });
    expect(sideBySide(null, buildLog(d), d.bags[0], b, NOW, 'filter').rows[4]).toMatchObject({ name: 'Brewer', yours: 'Switch' });
  });
  it('mentions the pressure when they play with it', () => {
    expect(view({ ...espressoFound, notes: '0:00 Pre-infuse at 3 bar. 0:10 Ramp to 9 bar' }).why.join(' ')).toMatch(/9 bar/);
    expect(view(espressoFound).why.join(' ')).not.toMatch(/bar/);
  });
  it('shows where a filter setting lands on the dial, and why it starts between two', () => {
    const v = view(v60Found);
    expect(v.rows.map((r) => [r.name, r.theirs, r.yours])).toEqual([
      ['Coffee', '15 g', '15 g'], ['Water', '250 g', '250 g'], ['Temperature', '94 °C', '94 °C'], ['Time', '2:45-3:15', '2:45-3:15'], ['Brewer', 'Hario V60 02', 'Switch, valve open'], ['Grinder', 'Comandante C40, 24 clicks', '8.85'],
    ]);
    expect(v.dial).toEqual({ grinder: 'Comandante C40', theirs: '24 clicks', from: [15, 25], place: 0.9, mine: [3.3, 9.3], theirs_here: 8.7, own: 9, start: 8.85 });
    expect(v.why.join(' ')).toMatch(/halfway/);
  });
  it('says whose pours these are', () => {
    expect(view(v60Found).pours).toBe('theirs');
    expect(view({ ...v60Found, steps: [] }).pours).toBe('own');
    expect(view({ ...v60Found, steps: [] }).why.join(' ')).toMatch(/pours/);
    const press = view({ ...v60Found, gear: 'AeroPress' });
    expect(row(press, 'Brewer').yours).toBe('Switch');
    expect(press.why[0]).toMatch(/can't brew the AeroPress way/);
  });
  it('says what happens to a grind it can\'t convert', () => {
    expect(view({ ...v60Found, grinder: 'Some Other Mill', grind: '7' })).toMatchObject({ dial: null, why: [expect.stringMatching(/valve open/), expect.stringMatching(/can't be converted/)] });
    expect(view({ ...v60Found, grinder: '', grind: 'medium-fine' }).why.join(' ')).toMatch(/"medium-fine" is a word/);
  });
  it('shows the range where K\'s own anchor puts it', () => {
    const b = medium({ recipes: [v60Found] });
    const d = logData({ beans: [b], bags: [bag({ roast_date: '2026-12-12' })], brews: [brew({ taste: { extraction: 0, strength: 0, flags: [] }, bag_id: 'g1' })] });
    const anchor = filterAnchorFrom(d.brews[0], d, 'a1', NOW);
    const v = sideBySide(v60Found, buildLog({ ...d, filterAnchors: [anchor] }), d.bags[0], b, NOW);
    const moved = v.dial!.mine[0] - 3.3;
    expect(moved).not.toBe(0);
    expect(v.dial!.mine[1] - 9.3).toBeCloseTo(moved, 2);
    expect(v.dial!.theirs_here - 8.7).toBeCloseTo(moved, 2);
    expect(v.uncalibrated).toBe(false);
  });
  it('starts from K\'s own balanced brew once there is one of another bag', () => {
    const b = medium({ recipes: [v60Found] });
    const plan = { dose_g: 15, water_g: 250, water_temp_c: 94, grind_setting: 8.6 };
    const d = logData({ beans: [b], bags: [bag({ id: 'g2', roast_date: '2026-12-12' }), bag()], brews: [brew({ recipe_id: 'f1', plan, ...plan })] });
    const v = sideBySide(v60Found, buildLog(d), d.bags[0], b, NOW);
    expect(row(v, 'Grinder').yours).toBe('8.60');
    expect(v).toMatchObject({ dial: null, why: [expect.stringMatching(/brewed this one before/), expect.stringMatching(/valve open/)] });
  });
  it('says when all of it does not fit behind the closed valve', () => {
    const v = view({ ...switchFound, dose_g: 24, out_g: 400, steps: [{ at_s: 0, to_g: 400, say: 'Pour to {g}', valve: 'closed' }, { at_s: 150, to_g: null, say: 'Open the valve', valve: 'open' }] });
    expect(row(v, 'Water').yours).toBe('250 g');
    expect(v.why.join(' ')).toMatch(/250 g/);
    expect(view(hybridFound).why.join(' ')).not.toMatch(/doesn't fit/);
    expect(view({ ...switchFound, grinder: 'C40', grind: '26 clicks' }).why[0]).toMatch(/Made for your brewer/);
    expect(view(switchFound).why).toEqual([expect.stringMatching(/Made for your brewer/), expect.stringMatching(/What they don't say/)]);
  });
});
