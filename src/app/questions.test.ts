import { describe, expect, it } from 'vitest';
import { defaultRules } from '../engine';
import { espressoFound, hybridFound, switchFound, v60Found } from '../engine/testRecipes';
import type { FoundRecipe } from '../engine';
import { parseRecipes } from '../parser/recipe';
import { recipeText } from '../parser/recipeText';
import { defaultSettings } from '../storage/db';
import { bean, roaster } from '../storage/testData';
import { isQuestion, recipeQuestion } from './questions';

const coffee = bean({
  region: 'Yirgacheffe', producer_or_farm: 'Hama washing station', notes: 'A present from my sister', roaster_recipe: 'Recipe: Filter\nCoffee: 99 g',
  agtron: 72, tasting_notes: 'jasmine, peach',
});
const settings = { ...defaultSettings, basket_rated_g: 18, max_dose_passing_coin_test_g: null };
const ask = (kind: FoundRecipe['kind'], changes = {}) => recipeQuestion({ kind, bean: { ...coffee, ...changes }, roaster: roaster.name, settings, rules: defaultRules });

const NAME = /^([A-Z][A-Za-z ]*):/;
const linesOf = (text: string) => text.split('\n').filter((l) => NAME.test(l));
const names = (text: string) => linesOf(text).map((l) => l.match(NAME)![1]);
// The form at the end of a question.
const formOf = (question: string, first: string) => question.slice(question.lastIndexOf(`\n${first}:`) + 1);

describe('the question about recipes', () => {
  it('holds what is on the bag', () => {
    expect(ask('filter')).toContain(`
Roaster: Test Roaster
Coffee: Kochere
Country: Ethiopia
Region: Yirgacheffe
Producer: Hama washing station
Variety: Heirloom
Process: Washed
Altitude: 1950-2200 m
Roast: Light
Tasting notes: jasmine, peach
`);
  });
  it('leaves out what is not known, and an altitude that only comes from the country', () => {
    const text = ask('filter', { region: '', producer_or_farm: '', variety: '', tasting_notes: '', origin_country: null, altitude_masl: { min: 1800, max: 2200, defaulted_from_origin: true } });
    expect(text).toContain('\nRoaster: Test Roaster\nCoffee: Kochere\nProcess: Washed\nRoast: Light\n\n');
  });
  it('says so when it is decaf', () => {
    expect(ask('filter', { decaf: true })).toContain('\nProcess: Washed, decaf\n');
  });
  it("names the gear for this way of brewing, and not the other's", () => {
    expect(ask('espresso')).toContain('Rocket Appartamento TCA');
    expect(ask('espresso')).toContain('Timemore Sculptor 064S');
    expect(ask('espresso')).toContain('a basket for 18 g');
    expect(recipeQuestion({ kind: 'espresso', bean: coffee, roaster: '', settings: defaultSettings, rules: defaultRules })).not.toContain('basket');
    expect(ask('espresso')).not.toContain('Switch');
    expect(ask('filter')).toContain('Hario V60 Switch 02');
    expect(ask('filter')).toContain('Timemore Sculptor 064S');
    expect(ask('filter')).not.toContain('Rocket');
  });
  it('holds nothing else about K: no notes, no dates, no taste', () => {
    for (const kind of ['espresso', 'filter'] as const) {
      const text = ask(kind);
      for (const secret of ['sister', '99 g', '2026', coffee.id, 'r1', 'balanced']) expect(text).not.toContain(secret);
    }
  });

  // A form that a chat app fills in is one the app can read.
  const full = { url: 'https://example.com/brew-guide', why: 'Their own recipe for this coffee.', notes: 'Best after two weeks.' };
  it.each<[string, FoundRecipe]>([
    ['espresso', { ...espressoFound, ...full, time_s: [28, 32], gear: 'Lever machine', grinder: 'EK43', grind: '1.5' }],
    ['filter', { ...v60Found, ...full }],
  ])('asks for %s in the form the recipe reader knows', (kind, recipe) => {
    const text = recipeText(recipe);
    expect(names(formOf(ask(kind as FoundRecipe['kind']), 'Recipe'))).toEqual(names(text));
    const { id: _id, added_at: _at, ...read } = recipe;
    expect(parseRecipes(text)).toEqual([read]);
  });
  it('asks for the valve in words the reader knows', () => {
    const said = ask('filter').match(/"([^"]*valve[^"]*)"/g)!.map((w) => w.slice(1, -1));
    expect(said.length).toBeGreaterThan(0);
    const steps = said.map((w, i) => `${i}:00 ${w.replace('<grams>', String(50 + i * 100))}`).join('\n');
    const [{ steps: read }] = parseRecipes(`Recipe: Filter\nBrewer: Hario Switch\nCoffee: 15 g\nWater: 250 g\n${steps}`);
    expect(read.map((s) => s.valve)).toEqual(said.map((w) => (/open/i.test(w) ? 'open' : 'closed')));
    expect([switchFound, hybridFound].every((r) => parseRecipes(recipeText(r)).length === 1)).toBe(true);
  });
  it('is no recipe itself, when it is pasted back', () => {
    expect(parseRecipes(ask('filter'))).toEqual([]);
    expect(parseRecipes(ask('espresso'))).toEqual([]);
  });
});

it('knows its own question when it is pasted back', () => {
  const question = ask('filter');
  expect(isQuestion(question, question)).toBe(true);
  expect(isQuestion(`  ${question.replace(/\n+/g, ' ')}\n`, question)).toBe(true);
  expect(isQuestion(recipeText(v60Found), question)).toBe(false);
  expect(isQuestion('', question)).toBe(false);
});
