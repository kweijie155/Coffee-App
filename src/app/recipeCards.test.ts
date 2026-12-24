// What the Recipes screen shows and saves (SPEC 4.8).
import { describe, expect, it } from 'vitest';
import type { FoundRecipe } from '../engine';
import { espressoFound, hybridFound, switchFound, v60Found } from '../engine/testRecipes';
import { parseRecipes } from '../parser/recipe';
import { bag, bean, brew, logData, shot } from '../storage/testData';
import type { Bean } from '../storage/types';
import { filterAnchorFrom } from './filterLearning';
import { buildLog, logUsing, recipeFor } from './learning';
import { sideBySide, type RecipeView } from './recipeCards';

const NOW = new Date('2026-12-22T09:30:00Z');
const medium = (c: Partial<Bean> = {}) => bean({ roast_class_resolved: 'medium', origin_country: 'Brazil', altitude_masl: { min: 1300, max: 1500, defaulted_from_origin: false }, ...c });

describe('the log with another recipe in use', () => {
  it('is the same as one built for it', () => {
    const b = medium({ recipes: [espressoFound, v60Found] });
    const at = (day: number) => `2026-12-${day}T08:00:00Z`;
    const shots = [
      shot({ id: 's1', timestamp: at(18), grind_setting: 1.8 }), shot({ id: 's2', timestamp: at(19), grind_setting: 1.7, time_s: 29 }),
      shot({ id: 's3', timestamp: at(20), grind_setting: 1.6, time_s: 33, recipe_id: espressoFound.id }),
    ];
    const brews = [brew({ id: 'w1', timestamp: at(18) }), brew({ id: 'w2', timestamp: at(20), recipe_id: v60Found.id })];
    const d = logData({ beans: [b], bags: [bag({ roast_date: '2026-12-12' })], shots, brews });
    const log = buildLog(d);
    for (const recipe_in_use of [{ espresso: espressoFound.id }, { filter: v60Found.id }, { espresso: espressoFound.id, filter: v60Found.id }, {}]) {
      const using = { ...b, recipe_in_use };
      const built = buildLog({ ...d, beans: new Map([[b.id, using]]) });
      expect(recipeFor(logUsing(log, using), d.bags[0], using, NOW), JSON.stringify(recipe_in_use)).toEqual(recipeFor(built, d.bags[0], using, NOW));
    }
    // And they differ, so this compares something.
    const [with1, without] = [{ espresso: espressoFound.id }, {}].map((recipe_in_use) => recipeFor(logUsing(log, { ...b, recipe_in_use }), d.bags[0], { ...b, recipe_in_use }, NOW).learning.log.shots.map((s) => s.id));
    expect([with1, without]).toEqual([['s3'], ['s1', 's2']]);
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
    expect(own).toMatchObject({ why: [], dial: null, pictures: { theirs: null, yours: { what: 'espresso', full: 0.62 } } });
    const filter = sideBySide(null, buildLog(d), d.bags[0], b, NOW, 'filter');
    expect(filter.rows[4]).toMatchObject({ name: 'Brewer', yours: 'Switch' });
    expect([own.method, filter.method]).toEqual([null, expect.stringMatching(/Switch/)]);
    expect(filter.steps.length).toBeGreaterThan(1);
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
    expect(v.dial).toEqual({ grinder: 'Comandante C40', theirs: '24 clicks', ends: ['15', '25'], place: 0.9, mine: [3.3, 9.3], theirs_here: 8.7, own: 9, own_name: "The app's V60", start: 8.85 });
    expect(v.why.join(' ')).toMatch(/halfway/);
  });
  it("says so when the app's number is for a V60, because its own recipe for the Switch grinds coarser", () => {
    const own = (c: Partial<FoundRecipe>) => { const { dial, why } = view({ ...v60Found, ...c }); return [dial!.own_name, /for a V60 the app itself would start/.test(why.join(' '))]; };
    expect(own({})).toEqual(["The app's V60", true]);
    expect(own({ ...switchFound, grinder: 'Comandante C40', grind: '24 clicks' })).toEqual(["The app's own", false]);
  });
  it('needs no chart for the same grinder', () => {
    const v = view({ ...v60Found, grinder: 'Timemore Sculptor 064S', grind: '8.5' });
    expect(v.dial).toMatchObject({ theirs: '8.5', theirs_here: 8.5, own: 9, start: 8.75 });
    expect(v.why.join(' ')).toMatch(/same grinder/);
    expect(v.why.join(' ')).not.toMatch(/chart/);
  });
  it('draws the drink of each: a cup as full as its ratio makes it, or the brewer', () => {
    const pictures = (r: FoundRecipe) => view(r).pictures;
    // 1:3.2 is the longest the app makes, and fills the cup.
    expect(pictures({ ...espressoFound, dose_g: 20, out_g: 40 })).toEqual({ theirs: { what: 'espresso', full: 0.62 }, yours: { what: 'espresso', full: 0.62 } });
    expect(pictures({ ...espressoFound, out_g: 90 })).toEqual({ theirs: { what: 'espresso', full: 1 }, yours: { what: 'espresso', full: 1 } });
    expect(pictures({ ...espressoFound, out_g: null, ratio: null }).theirs).toEqual({ what: 'espresso', full: null });
    expect(pictures(v60Found)).toEqual({ theirs: { what: 'cone', open: true }, yours: { what: 'switch', open: true } });
    expect(pictures(switchFound)).toEqual({ theirs: { what: 'switch', open: false }, yours: { what: 'switch', open: false } });
    expect(pictures({ ...v60Found, gear: 'AeroPress' })).toEqual({ theirs: { what: 'press', open: false }, yours: { what: 'switch', open: false } });
  });
  it('knows which numbers stay as they are', () => {
    const same = (v: RecipeView) => v.rows.filter((r) => r.same).map((r) => r.name);
    expect(same(view(espressoFound))).toEqual(['Dose', 'Yield']);
    expect(same(view(v60Found))).toEqual(['Coffee', 'Water', 'Temperature', 'Time']);
    expect(same(view({ ...espressoFound, dose_g: 20, out_g: 40, time_s: [25, 30] }))).toEqual(['Time']);
  });
  it('names their setting in their own words, or shorter', () => {
    const theirs = (c: Partial<FoundRecipe>) => view({ ...v60Found, ...c }).dial!.theirs;
    expect(theirs({ grinder: '1Zpresso J-Ultra', grind: '2.2.0' })).toBe('2.2.0');
    expect(theirs({ grind: '24 clicks from fully closed, medium-fine' })).toBe('24 clicks');
    expect(theirs({ grinder: '', grind: '600 microns, like coarse salt' })).toBe('600 µm');
  });
  it('shows the pours as they go on this gear', () => {
    const says = (r: FoundRecipe) => view(r).steps.map((s) => [s.at_s, s.say]);
    expect(says(v60Found)).toEqual([[0, 'Pour to 45\u00a0g and swirl'], [45, 'Pour to 150\u00a0g'], [80, 'Pour to 250\u00a0g'], [110, 'Swirl gently']]);
    // Another brewer's pours are the app's own.
    expect(says({ ...v60Found, gear: 'AeroPress' })).toEqual(says({ ...v60Found, gear: 'AeroPress', steps: [] }));
    expect(says({ ...v60Found, gear: 'AeroPress' }).length).toBeGreaterThan(1);
    expect(view(espressoFound).steps).toEqual([]);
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
