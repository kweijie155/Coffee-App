// The recipes that come with the app: whether the file holds together, and which ones
// a coffee gets (recipe_library.json).
import { describe, expect, it } from 'vitest';
import { defaultRules, espressoSource, filterRule, onDial, type FoundRecipe, type LibraryRecipe, type Process, type RoastClass } from '../engine';
import { ROAST_CLASSES } from '../parser/glossary';
import glossary from '../../docs/knowledge-bank/data/bean_glossary.json';
import { parseRecipes } from '../parser/recipe';
import { recipeText } from '../parser/recipeText';
import { bean } from '../storage/testData';
import { addRecipes } from './recipes';
import { aboutCoffee, asRead, isAdded, matching, ranked, reason, suggestions, type About } from './library';

const { recipes } = defaultRules.lib;
const PROCESSES: Process[] = ['washed', 'natural', 'honey', 'experimental', 'wet_hulled'];
const about = (c: Partial<About> = {}): About => ({ coffee: 'Tiny Bird', roaster: 'Paper Boat', origin: null, roast: 'light', process: 'washed', ...c });
const read = (r: LibraryRecipe) => asRead({ recipe: r, why: null });
const kept = (r: LibraryRecipe): FoundRecipe => ({ id: r.id, added_at: '2026-12-28T00:00:00.000Z', ...read(r) });
const ratioOf = (r: LibraryRecipe) => r.ratio ?? r.out_g! / r.dose_g!;
const ids = (all: { recipe: LibraryRecipe }[]) => all.map((f) => f.recipe.id);

describe('the library', () => {
  it('has enough of both, each once', () => {
    expect(recipes.filter((r) => r.kind === 'espresso').length).toBeGreaterThanOrEqual(15);
    expect(recipes.filter((r) => r.kind === 'filter').length).toBeGreaterThanOrEqual(15);
    expect(new Set(recipes.map((r) => r.id)).size).toBe(recipes.length);
    expect(new Set(recipes.map((r) => read(r).by)).size).toBe(recipes.length); // K tells them apart by it
  });
  it.each(recipes)('$id says where it is from and what it suits, in words the app knows', (r) => {
    expect(r.url).toMatch(/^https:\/\//);
    expect(r.tag).toMatch(/^sourced/);
    expect(r.roasts.length).toBeGreaterThan(0);
    for (const level of r.roasts) expect(ROAST_CLASSES).toContain(level);
    for (const process of r.processes ?? []) expect(PROCESSES).toContain(process);
    for (const country of r.origins ?? []) expect(Object.keys(glossary.origin_altitude_defaults_masl)).toContain(country);
    expect(JSON.stringify(r)).not.toMatch(/[\u2013\u2014]/);
  });
  it.each(recipes)('$id has numbers that can be true', (r) => {
    const limits = defaultRules.conv.plausible[r.kind];
    const inside = (x: number | null | undefined, [low, high]: number[]) => { if (x != null) expect(x).toBeGreaterThanOrEqual(low); if (x != null) expect(x).toBeLessThanOrEqual(high); };
    inside(r.dose_g, limits.dose_g);
    inside(ratioOf(r), limits.ratio);
    inside(r.temp_c, defaultRules.conv.plausible.temp_c);
    r.time_s?.forEach((t) => inside(t, limits.time_s));
    if (r.time_s) expect(r.time_s[0]).toBeLessThanOrEqual(r.time_s[1]);
    if (r.kind === 'espresso') return expect(r.steps).toBeUndefined();
    // Every pour is later than the one before, and holds more. The last one is all the water.
    const steps = r.steps!;
    expect(steps[0].at_s).toBe(0);
    steps.slice(1).forEach((s, i) => expect(s.at_s).toBeGreaterThan(steps[i].at_s));
    const pours = steps.flatMap((s) => (s.to_g ? [s.to_g] : []));
    pours.slice(1).forEach((g, i) => expect(g).toBeGreaterThan(pours[i]));
    expect(pours.at(-1)).toBe(r.out_g);
    if (r.time_s) expect(r.time_s[0]).toBeGreaterThan(steps.at(-1)!.at_s);
    for (const s of steps) expect(s.say.includes('{g}')).toBe(s.to_g !== undefined);
  });
  it.each(recipes)('$id is named after what it does', (r) => {
    const ratio = ratioOf(r);
    if (r.kind === 'espresso') {
      const usual = ratio < 1.85 ? 'short' : ratio < 2.2 ? 'classic' : ratio < 2.8 ? 'longer' : 'long';
      return expect(r.way).toBe(usual === 'long' && r.time_s![1] < 23 ? 'fast' : usual);
    }
    const valves = r.steps!.flatMap((s) => (s.valve ? [s.valve] : []));
    const pours = r.steps!.filter((s) => s.to_g).length;
    if (valves.length) return expect(r.way).toBe(valves[0] === 'closed' ? 'steep_first' : 'steep_later');
    expect(r.way).toBe(pours === 2 ? 'one_pour' : pours === 3 ? 'two_pours' : 'small_pours');
  });
  it.each(recipes)('$id can be shared as text and read back', (r) => {
    expect(parseRecipes(recipeText(read(r)))).toEqual([read(r)]);
  });
  it.each(recipes)('$id works out for this gear', (r) => {
    if (r.kind === 'espresso') {
      const source = espressoSource(kept(r));
      expect(Math.abs(source.ratio! - ratioOf(r))).toBeLessThan(0.1);
      return;
    }
    const rule = filterRule(kept(r));
    expect(rule.found!.method).toBe('theirs');
    expect(rule.found!.kind).toBe(r.way.startsWith('steep') ? 'switch' : 'cone');
    expect(rule.water_g).toBe(r.out_g); // nothing has to be scaled down
    expect(rule.steps!.length).toBe(r.steps!.length);
    // Their grinder is one the app knows, or they only gave a word for it.
    if (r.grinder) expect(onDial(r.grinder, r.grind!)).not.toBeNull();
  });
});

describe('what fits a coffee', () => {
  it('starts with its own recipe, then one of its roaster', () => {
    const [first, second] = ranked('espresso', about({ coffee: 'Red Brick', roaster: 'Square Mile Coffee Roasters', roast: 'dark' }));
    expect(first).toMatchObject({ recipe: { id: 'square_mile_red_brick' }, why: 'coffee' });
    expect(second.why).not.toBe('coffee');
    expect(ranked('espresso', about({ coffee: 'Sweetshop', roaster: 'Square Mile' }))[0]).toMatchObject({ recipe: { id: 'square_mile_red_brick' }, why: 'roaster' });
    // The same name from somebody else is another coffee, unless K didn't say whose it is.
    expect(ranked('espresso', about({ coffee: 'Red Brick' })).find((f) => f.recipe.id === 'square_mile_red_brick')!.why).not.toBe('coffee');
    expect(ranked('espresso', about({ coffee: 'Red Brick', roaster: '' }))[0].why).toBe('coffee');
    // A name inside another word is no match.
    expect(ranked('filter', about({ roaster: 'Arizona Roasting' })).some((f) => f.why === 'roaster')).toBe(false);
    expect(ranked('filter', about({ roaster: 'ONA' }))[0].why).toBe('roaster');
  });
  it('then takes one for a coffee from the same country, if the roast is close', () => {
    expect(ranked('espresso', about({ origin: 'Ethiopia' }))[0]).toMatchObject({ recipe: { id: 'drop_ethiopia' }, why: 'origin' });
    expect(ranked('filter', about({ origin: 'Kenya', roast: 'medium_light' }))[0]).toMatchObject({ recipe: { origins: ['Kenya'] }, why: 'origin' });
    expect(ranked('espresso', about({ origin: 'Ethiopia', roast: 'dark' }))[0].why).toBe('roast');
    // Of two for the same country, the one with the same process.
    const [first] = ranked('filter', about({ origin: 'Ethiopia', process: 'natural' }));
    expect(first.recipe).toMatchObject({ origins: ['Ethiopia'], processes: ['natural'] });
  });
  it('then goes by the roast level, and by the brewer K has', () => {
    const all = ranked('filter', about({ roast: 'light' }));
    const [first] = all;
    expect(first.recipe.roasts).toContain('light');
    expect(first.recipe.gear).toContain('Switch');
    const unfit = all.findIndex((f) => !f.recipe.roasts.includes('light'));
    expect(all.slice(unfit).every((f) => !f.recipe.roasts.includes('light'))).toBe(true);
    expect(all.length).toBe(recipes.filter((r) => r.kind === 'filter').length); // all can be found
  });
  it('prefers one for this process when the roast is the same', () => {
    const for_ = (process: Process) => suggestions('filter', about({ process, roast: 'light' })).map((f) => f.recipe.processes ?? []);
    expect(for_('experimental').some((p) => p.includes('experimental'))).toBe(true);
    expect(for_('washed').some((p) => p.includes('experimental') || p.includes('natural'))).toBe(false);
  });
  it.each(ROAST_CLASSES.flatMap((roast) => PROCESSES.flatMap((process) => (['espresso', 'filter'] as const).map((kind) => ({ kind, roast, process })))))(
    'has three different ideas for $kind with a $roast $process', ({ kind, roast, process }) => {
      const three = suggestions(kind, about({ roast, process }));
      expect(three.length).toBe(3);
      expect(new Set(three.map((f) => f.recipe.way)).size).toBe(3);
      const far = (r: LibraryRecipe) => Math.min(...r.roasts.map((x: RoastClass) => Math.abs(ROAST_CLASSES.indexOf(x) - ROAST_CLASSES.indexOf(roast))));
      for (const { recipe } of three) expect(far(recipe), recipe.id).toBeLessThanOrEqual(1);
      expect(far(three[0].recipe)).toBe(0);
    },
  );
  it('says why, in words', () => {
    const said = (c: Partial<About>, kind: 'espresso' | 'filter' = 'espresso') => { const a = about(c); return reason(ranked(kind, a)[0], a); };
    expect(said({ coffee: 'Red Brick', roaster: 'Square Mile' })).toBe('Made for this coffee');
    expect(said({ roaster: 'Square Mile' })).toBe('From the roaster of this coffee');
    expect(said({ origin: 'Ethiopia' })).toBe('For a coffee from Ethiopia');
    expect(said({ origin: 'Ethiopia', process: 'natural' }, 'filter')).toBe('For a natural from Ethiopia');
    expect(said({ roast: 'dark' })).toBe('For dark roasts');
  });
});

describe('looking through the library', () => {
  const all = ranked('filter', about());
  it('finds a person, a roaster, a brewer, a country, a roast level or what it is good for', () => {
    expect(ids(matching(all, 'winton'))).toEqual(['winton_five_pours']);
    expect(ids(matching(all, 'la cabra')).sort()).toEqual(['la_cabra_switch', 'la_cabra_v60']);
    for (const f of matching(all, 'switch')) expect(f.recipe.gear).toContain('Switch');
    expect(matching(all, 'kenya').length).toBeGreaterThan(0);
    expect(matching(all, 'sweeter').every((f) => f.recipe.good.includes('sweet'))).toBe(true);
    expect(matching(all, 'singapore').length).toBeGreaterThan(1);
    expect(matching(all, 'champion').length).toBeGreaterThan(3);
  });
  it('wants every word, and minds neither capitals nor accents', () => {
    expect(ids(matching(all, 'Wolfl'))).toEqual(['wolfl_2024']);
    expect(ids(matching(all, 'cabra SWITCH'))).toEqual(['la_cabra_switch']);
    expect(matching(all, 'cabra aeropress')).toEqual([]);
  });
  it('keeps the order, and gives all of them when nothing is typed', () => {
    expect(matching(all, '  ')).toEqual(all);
    const some = matching(all, 'pour');
    expect(some).toEqual(all.filter((f) => some.includes(f)));
  });
  it('can keep only those that are good for something', () => {
    const quick = matching(all, '', 'clean');
    expect(quick.length).toBeGreaterThan(2);
    expect(quick.every((f) => f.recipe.good.includes('clean'))).toBe(true);
    expect(matching(all, 'cabra', 'body')).toEqual([]);
  });
});

describe('one that K adds', () => {
  const [first] = ranked('filter', about());
  it('becomes a recipe of the coffee like any other', () => {
    const { bean: with_, added } = addRecipes(bean(), [asRead(first)], new Date('2026-12-28T00:00:00Z'));
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({ kind: 'filter', url: first.recipe.url, by: `${first.recipe.by}, ${first.recipe.name}` });
    expect(isAdded(with_, first.recipe)).toBe(true);
    expect(isAdded(bean(), first.recipe)).toBe(false);
  });
  it('says on its card why it is there', () => {
    expect(asRead({ recipe: recipes.find((r) => r.id === 'drop_ethiopia')!, why: 'origin' })).toMatchObject({ fit: 'similar_coffee' });
    expect(asRead({ recipe: recipes.find((r) => r.id === 'square_mile_red_brick')!, why: 'coffee' })).toMatchObject({ fit: 'this_coffee' });
    const { fit, why } = asRead({ recipe: recipes.find((r) => r.id === 'la_cabra_rich')!, why: 'roast' });
    expect(fit).toBeNull();
    expect(why).toBe('Sweeter, with more body, good with milk.');
  });
  it('goes by what K wrote about the coffee', () => {
    const b = bean({ coffee_name: 'Tiny Bird', origin_country: 'Kenya', roast_class_resolved: 'medium', process_normalised: 'natural' });
    expect(aboutCoffee(b, 'Paper Boat')).toEqual({ coffee: 'Tiny Bird', roaster: 'Paper Boat', origin: 'Kenya', roast: 'medium', process: 'natural' });
  });
});
