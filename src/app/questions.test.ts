import { describe, expect, it } from 'vitest';
import { defaultRules } from '../engine';
import { espressoFound, hybridFound, switchFound, v60Found } from '../engine/testRecipes';
import type { FoundRecipe } from '../engine';
import { parseLabel } from '../parser/label';
import { parseRecipes } from '../parser/recipe';
import { recipeText } from '../parser/recipeText';
import { defaultSettings } from '../storage/db';
import { bean, roaster } from '../storage/testData';
import { claudeLink, isQuestion, labelQuestion, recipeQuestion } from './questions';

const coffee = bean({
  region: 'Yirgacheffe', producer_or_farm: 'Hama washing station', notes: 'A present from my sister', roaster_recipe: 'Recipe: Filter\nCoffee: 99 g',
  agtron: 72, tasting_notes: 'jasmine, peach',
});
const settings = { ...defaultSettings, basket_rated_g: 18, max_dose_passing_coin_test_g: null };
const ask = (kind: FoundRecipe['kind'], changes = {}) => recipeQuestion({ kind, bean: { ...coffee, ...changes }, roaster: roaster.name, settings, rules: defaultRules });

const NAME = /^([A-Z][A-Za-z ]*):/;
const linesOf = (text: string) => text.split('\n').filter((l) => NAME.test(l));
const names = (text: string) => linesOf(text).map((l) => l.match(NAME)![1]);
// The form at the end of a question, and the same form filled in.
const formOf = (question: string, first: string) => question.slice(question.lastIndexOf(`\n${first}:`) + 1);
const filled = (form: string, values: Record<string, string>) => linesOf(form).map((l) => `${l.match(NAME)![1]}: ${values[l.match(NAME)![1]]}`).join('\n');

describe('the question about a photo of a bag', () => {
  const values = {
    Roaster: 'Paper Boat Roasters', Coffee: 'Kochere', Country: 'Ethiopia', Region: 'Yirgacheffe', Producer: 'Hama washing station', Variety: 'Heirloom', Process: 'Washed',
    Roast: 'Light', 'Best for': 'filter', Altitude: '1900-2100 m', 'Roast date': '2026-12-12', 'Best before': '2027-06-12', Weight: '250 g', 'Tasting notes': 'peach, black tea',
  };
  const form = formOf(labelQuestion(), 'Roaster').split('\n\n')[0];

  it('asks for exactly what the label reader can take', () => {
    expect(names(form)).toEqual(Object.keys(values));
    const { fields, warnings, ignored } = parseLabel(filled(form, values), { today: '2026-12-22' });
    expect(Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.value]))).toEqual({
      roaster: 'Paper Boat Roasters', coffee_name: 'Kochere', origin: 'Ethiopia', region: 'Yirgacheffe', producer: 'Hama washing station', variety: 'Heirloom', process: 'washed',
      roast_class: 'light', intended_use: 'filter', altitude: { min: 1900, max: 2100 }, roast_date: '2026-12-12', best_before: '2027-06-12', weight_g: 250, tasting_notes: 'peach, black tea',
    });
    expect([warnings, ignored]).toEqual([[], []]);
  });
  it('says so when there are more photos of it', () => {
    expect(labelQuestion()).toContain('the coffee bag in my photo.\n');
    expect(labelQuestion(2)).toContain('the coffee bag in my 2 photos. They show different sides of it.\n');
    expect(labelQuestion(2).split('\n').slice(1)).toEqual(labelQuestion().split('\n').slice(1));
  });
  it('asks for a printed recipe in the form the recipe reader knows', () => {
    const recipe = formOf(labelQuestion(), 'Recipe');
    expect(names(recipe)).toEqual(['Recipe', 'Coffee', 'Water', 'Temperature', 'Grind', 'Time']);
  });
});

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

  // A form that Claude fills in is one the app can read.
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

it('opens Claude with the question in it', () => {
  const link = new URL(claudeLink('Coffee & cake?\nBy: "Lena"'));
  expect(link.origin + link.pathname).toBe('https://claude.ai/new');
  expect(link.searchParams.get('q')).toBe('Coffee & cake?\nBy: "Lena"');
});
