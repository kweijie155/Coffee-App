import { describe, expect, it } from 'vitest';
import { filterRule } from '../engine';
import { parseRecipes, type ReadRecipe } from './recipe';

const FILTER = `Recipe: Filter
By: Paper Boat Roasters
Link: https://example.com/brew-guide
For: this coffee
Why: Their own recipe for this coffee. It is from this harvest.
Brewer: V60
Coffee: 15 g
Water: 250 g
Temperature: 94 C
Grinder: Comandante C40
Grind: 24 clicks
Time: 2:45-3:15
0:00 Pour to 45 g and swirl
0:45 Pour to 150 g
1:20 Pour to 250 g`;

const ESPRESSO = `Recipe: Espresso
By: Harbour Coffee
For: similar coffee
Machine: Lever machine
Coffee: 18 g
Out: 42 g
Temperature: 93 C
Grinder: not given
Time: 28-32 s
Notes: They like it a little faster in milk.`;

const one = (text: string): ReadRecipe => {
  const found = parseRecipes(text);
  expect(found, text).toHaveLength(1);
  return found[0];
};
const pours = (text: string) => one(text).steps.map((s) => [s.at_s, s.to_g, s.say]);

describe("a recipe in the app's own form", () => {
  it('is read with its pours', () => {
    expect(one(FILTER)).toEqual({
      kind: 'filter', by: 'Paper Boat Roasters', url: 'https://example.com/brew-guide', fit: 'this_coffee', why: 'Their own recipe for this coffee. It is from this harvest.',
      dose_g: 15, out_g: 250, ratio: null, temp_c: 94, time_s: [165, 195], from_first_drip: false, gear: 'V60', grinder: 'Comandante C40', grind: '24 clicks',
      steps: [
        { at_s: 0, to_g: 45, say: 'Pour to {g} and swirl', valve: null },
        { at_s: 45, to_g: 150, say: 'Pour to {g}', valve: null },
        { at_s: 80, to_g: 250, say: 'Pour to {g}', valve: null },
      ],
      notes: '',
    });
  });
  it('is read for espresso, and what is not known stays empty', () => {
    expect(one(ESPRESSO)).toEqual({
      kind: 'espresso', by: 'Harbour Coffee', url: null, fit: 'similar_coffee', why: '', dose_g: 18, out_g: 42, ratio: null, temp_c: 93, time_s: [28, 32],
      from_first_drip: false, gear: 'Lever machine', grinder: '', grind: '', steps: [], notes: 'They like it a little faster in milk.',
    });
  });
  it('can be one of several, with words around them', () => {
    const found = parseRecipes(`I found two recipes that fit.\n\n${FILTER}\n\n${ESPRESSO}\n\nDo you want a version for 30 g?`);
    expect(found.map((r) => [r.kind, r.by, r.dose_g, r.out_g, r.steps.length])).toEqual([['filter', 'Paper Boat Roasters', 15, 250, 3], ['espresso', 'Harbour Coffee', 18, 42, 0]]);
  });
  it('is read through the marks a chat adds', () => {
    const marked = FILTER.split('\n').map((l) => (/^\d/.test(l) ? `- **${l.split(' ')[0]}** ${l.split(' ').slice(1).join(' ')}` : `**${l.replace(':', ':**')}  `)).join('\n')
      .replace('**Recipe:** Filter', '### 1. Recipe: Filter').replace('https://example.com/brew-guide', '[Brew guide](https://example.com/brew-guide)');
    expect(one(`\`\`\`\n${marked}\n\`\`\``)).toEqual(one(FILTER));
  });
  it('without units, with others, or with the words next to the numbers', () => {
    expect(one('Recipe: Filter\nCoffee: 15\nWater: 250\nTemperature: 94\nTime: 3:00')).toMatchObject({ dose_g: 15, out_g: 250, temp_c: 94, time_s: [180, 180] });
    expect(one('Recipe: Filter\nCoffee: 15 grams\nWater: 250 ml at 201 F\nTime: about 3 minutes')).toMatchObject({ dose_g: 15, out_g: 250, temp_c: 93.9, time_s: [180, 180] });
  });
  it.each([['this roaster', 'this_roaster'], ['This coffee.', 'this_coffee'], ['a similar coffee', 'similar_coffee'], ['the method, any coffee', 'method'], ['my aunt', null]])('is for "%s": %s', (words, fit) => {
    expect(one(FILTER.replace('this coffee', words)).fit).toBe(fit);
  });
  it.each(['not given', 'Not stated on the page.', 'n/a', '-', '(unknown)', 'not visible', '<theirs>'])('says nothing with "Grinder: %s"', (words) => {
    expect(one(FILTER.replace('Comandante C40', words).replace('24 clicks', words))).toMatchObject({ grinder: '', grind: '', dose_g: 15 });
  });
  it('that stops half way is no recipe, or one without its last pour', () => {
    expect(parseRecipes(FILTER.split('\n').slice(0, 7).join('\n'))).toEqual([]);
    expect(pours(FILTER.replace(' 250 g', '').replace(/250 g$/, ''))).toEqual([[0, 45, 'Pour to {g} and swirl'], [45, 150, 'Pour to {g}'], [80, null, 'Pour']]);
  });
});

describe('a recipe in a line or two', () => {
  it.each<[string, Partial<ReadRecipe>]>([
    ['18 g in, 42 g out, 28-32 s, 93 °C', { kind: 'espresso', dose_g: 18, out_g: 42, time_s: [28, 32], temp_c: 93 }],
    ['18g in 40g out in 28 seconds', { kind: 'espresso', dose_g: 18, out_g: 40, time_s: [28, 28] }],
    ['18g \u2192 40g | 28s', { kind: 'espresso', dose_g: 18, out_g: 40, time_s: [28, 28] }],
    ['18g/40g/28s', { kind: 'espresso', dose_g: 18, out_g: 40, time_s: [28, 28] }],
    ['18.5 g of coffee, 36\u201340 g in the cup', { kind: 'espresso', dose_g: 18.5, out_g: 38, time_s: null }],
    ['18,5 g in - 40 g out', { kind: 'espresso', dose_g: 18.5, out_g: 40 }],
    ['Espresso 1:2.5, 93 °C, 28 s', { kind: 'espresso', dose_g: null, out_g: null, ratio: 2.5, temp_c: 93, time_s: [28, 28] }],
    ['Ratio 2:1, 18 g, 0:28', { kind: 'espresso', dose_g: 18, ratio: 2, time_s: [28, 28] }],
    ['Dose 18g Yield 45g Time 26-30 seconds Temperature 94', { kind: 'espresso', dose_g: 18, out_g: 45, time_s: [26, 30], temp_c: 94 }],
    ['In: 18 g\nOut: 40 g\nTime: 28', { kind: 'espresso', dose_g: 18, out_g: 40, time_s: [28, 28] }],
    ['DOSE\n18 g\nYIELD\n42 g\nTIME\n28 s', { kind: 'espresso', dose_g: 18, out_g: 42, time_s: [28, 28] }],
    ['18 g\nDOSE\n42 g\nYIELD\n28 s\nTIME', { kind: 'espresso', dose_g: 18, out_g: 42, time_s: [28, 28] }],
    ['DOSE\nYIELD\nTIME\n18 g\n42 g\n28 s', { kind: 'espresso', dose_g: 18, out_g: 42, time_s: [28, 28] }],
    ['18 g in, 42 g out, 6 s pre-infusion, 30 s from the first drip', { kind: 'espresso', time_s: [30, 30], from_first_drip: true }],
    ['15g : 250g, 94C, 3:00', { kind: 'filter', dose_g: 15, out_g: 250, temp_c: 94, time_s: [180, 180] }],
    ['1:16, 15 g', { kind: 'filter', dose_g: 15, out_g: null, ratio: 16 }],
    ['1:15-1:17 at 92-94 °C', { kind: 'filter', dose_g: null, ratio: 16, temp_c: 93 }],
    ['60 g/l, 94 °C, 3 min', { kind: 'filter', ratio: 16.7, temp_c: 94, time_s: [180, 180] }],
    ['15 g coffee, 250 ml water at 205°F, 2 min 45 s', { kind: 'filter', dose_g: 15, out_g: 250, temp_c: 96.1, time_s: [165, 165] }],
    ['20 g of coffee and 320 g of water in a Kalita Wave, medium-fine, 2\'30"', { kind: 'filter', dose_g: 20, out_g: 320, gear: 'Kalita', grind: 'medium-fine', time_s: [150, 150] }],
    ['V60 | 15 g | 240 g | 96° | 22-24 clicks Comandante', { kind: 'filter', dose_g: 15, out_g: 240, temp_c: 96, gear: 'V60', grind: '22-24 clicks Comandante' }],
    ['粉量 15g 水量 250g 水温 92°C 時間 3分', { kind: 'filter', dose_g: 15, out_g: 250, temp_c: 92, time_s: [180, 180] }],
    ['Filter: 94 °C, 2:30-3:00', { kind: 'filter', dose_g: null, out_g: null, temp_c: 94, time_s: [150, 180] }],
  ])('%s', (text, recipe) => {
    expect(one(text)).toMatchObject(recipe);
  });
});

describe('the grinder', () => {
  const ground = (text: string) => { const { grinder, grind } = one(text); return [grinder, grind]; };
  it('and its setting can be in two parts of a line', () => {
    expect(ground('V60, 15 g coffee, 250 g water at 94 °C\nComandante C40, 24 clicks')).toEqual(['Comandante C40', '24 clicks']);
    expect(ground('V60, 15 g, 250 g, 24 clicks, Comandante')).toEqual(['Comandante C40', '24 clicks']);
    expect(ground('V60, 15 g, 250 g\n1Zpresso K-Ultra, 7.5')).toEqual(['1Zpresso K-Ultra', '7.5']);
    expect(ground('18 g in, 40 g out, EK43, setting 2.5, 94 °C')).toEqual(['Mahlkönig EK43', 'setting 2.5']);
  });
  it('can hold its setting', () => {
    expect(ground('V60, 15 g, 250 g\nGrinder: Comandante C40, 24 clicks')).toEqual(['', 'Comandante C40, 24 clicks']);
    expect(ground('V60, 15 g, 250 g\nGrinder: Fellow Ode Gen 2 (4.1)')).toEqual(['', 'Fellow Ode Gen 2 (4.1)']);
    expect(ground('V60, 15 g, 250 g, K-Ultra at 7.5')).toEqual(['', 'K-Ultra at 7.5']);
    expect(ground('V60, 15 g, 250 g\nGrinder: Fellow Ode Gen 2')).toEqual(['Fellow Ode Gen 2', '']);
    expect(ground('V60, 15 g, 250 g\nGrinder setting: 24 clicks')).toEqual(['', '24 clicks']);
  });
  it('can be in a table, or away from its setting', () => {
    expect(ground('| Coffee | 15 g |\n| Water | 250 g |\n| Grinder | Comandante C40 |\n| Grind | 24 clicks |')).toEqual(['Comandante C40', '24 clicks']);
    expect(ground('V60 on the Comandante C40\nCoffee: 15 g\nWater: 250 g\nGrind: 24 clicks')).toEqual(['Comandante C40', '24 clicks']);
  });
  it('is not every C2, and a dose is no setting', () => {
    expect(ground('Lot C2, 18 g in, 40 g out')).toEqual(['', '']);
    expect(ground('18 g in, 40 g out, EK43, 94 °C')).toEqual(['', '']);
    expect(ground('V60, EK43, 15 g, 250 g, medium-fine')).toEqual(['', 'medium-fine']);
  });
});

describe('whose recipe it is', () => {
  it('can stand above it', () => {
    expect(one('By: Paper Boat Roasters\n18 g in, 42 g out, 28-32 s at 93 °C')).toMatchObject({ by: 'Paper Boat Roasters', dose_g: 18, out_g: 42 });
    expect(one('Recipe by Lena Morrow\nV60, 15 g coffee, 250 g water at 94 °C')).toMatchObject({ by: 'Lena Morrow', kind: 'filter' });
  });
  it('is the same for all below it', () => {
    expect(parseRecipes('By: Paper Boat Roasters\n\nEspresso\n18 g in, 42 g out, 93 °C\n\nV60\n15 g coffee, 250 g water, 94 °C').map((r) => [r.kind, r.by])).toEqual([['espresso', 'Paper Boat Roasters'], ['filter', 'Paper Boat Roasters']]);
    expect(parseRecipes(`${ESPRESSO}\n\n${FILTER.replace(/^By:.*\n/m, '')}`).map((r) => r.by)).toEqual(['Harbour Coffee', '']);
  });
  const [SHOT, BREW] = ['Espresso: 18 g in, 42 g out, 30 s', 'V60: 15 g coffee, 250 g water at 94 °C'];
  const names = (text: string) => parseRecipes(text).map((r) => r.by);
  it('is on top of the one it goes with, not under the one before', () => {
    expect(names(`${SHOT}\n\nBy: Lena Morrow\n${BREW}`)).toEqual(['', 'Lena Morrow']);
    expect(names(`${SHOT}\n\nRecipe by Lena Morrow\n${SHOT.replace('42', '36')}`)).toEqual(['', 'Lena Morrow']);
  });
  it('is above each of them when it is above the first', () => {
    expect(names(`By: Paper Boat Roasters\n${SHOT}\nBy: Lena Morrow\n${BREW}`)).toEqual(['Paper Boat Roasters', 'Lena Morrow']);
    expect(names(`By: Paper Boat Roasters\n${SHOT}\n\nBy: Lena Morrow\n${BREW}\n\nAeroPress: 14 g, 200 g water at 90 °C`)).toEqual(['Paper Boat Roasters', 'Lena Morrow', '']);
  });
  it('can stand under each of them', () => {
    expect(names(`${SHOT}\nBy: Paper Boat Roasters\n\n${BREW}\nBy: Lena Morrow`)).toEqual(['Paper Boat Roasters', 'Lena Morrow']);
    expect(names(`${SHOT}\nBy: Paper Boat Roasters\n${BREW}\nBy: Lena Morrow`)).toEqual(['Paper Boat Roasters', 'Lena Morrow']);
  });
  it('can have a full stop in it', () => expect(names(`By: St. Oak Coffee\n${SHOT}`)).toEqual(['St. Oak Coffee']));
});

describe('text without a recipe', () => {
  it('does not make one of a concentrate', () => expect(parseRecipes('AeroPress: 18 g, 110 g water at 80 °C, dilute to 220 g')).toEqual([]));
  it.each([
    '250 g, 1900 masl, 2:1',
    'Roasted for espresso and filter. 250 g. Best within 30 days.',
    'Espresso roast\n250 g\nRoasted 12:30 on 18/12/2026',
    'Paper Boat Roasters\nKochere\nRoast date: 2026-12-12\nAltitude: 1900-2100 masl\nWeight: 250 g',
    'Store below 25 °C. Rest it for 7-14 days.',
    'Coffee 18 g, water 110 g', // an AeroPress concentrate, or a mistake
    'We love this coffee as a filter brew.',
    '',
  ])('%s', (text) => {
    expect(parseRecipes(text)).toEqual([]);
  });
});

describe('a label or a page with two recipes', () => {
  const both = [
    { kind: 'espresso', dose_g: 18, out_g: 40, time_s: [28, 28], temp_c: null },
    { kind: 'filter', dose_g: 15, out_g: 250, time_s: [180, 180], temp_c: 94 },
  ];
  it.each([
    ['under their names', 'PAPER BOAT ROASTERS\nKochere, washed\n250 g\nESPRESSO\n18 g in / 40 g out / 28 s\nFILTER\n15 g / 250 g / 94 °C / 3:00'],
    ['in one line', 'Espresso 18g > 40g in 28s. V60 15g/250g 94C 3:00'],
    ['without their names', '18 g in, 40 g out, 28 s\n15 g coffee, 250 g water, 94 °C, 3:00'],
    ['in columns', 'ESPRESSO    FILTER\nDose: 18 g    15 g\nYield: 40 g    250 g\nTime: 28 s    3:00\nTemperature 94 °C'],
  ])('%s', (_, text) => {
    expect(parseRecipes(text)).toMatchObject(both);
  });
  it('keeps the brewer with the recipe above it', () => {
    expect(one('FILTER\n15 g / 250 g / 94 °C\nV60, medium-fine')).toMatchObject({ gear: 'V60', grind: 'medium-fine', temp_c: 94 });
  });
});

describe('a page with the pours apart from the rest', () => {
  const steps = [[0, 45, 'Pour to {g} and give it a swirl'], [45, 150, 'Pour to {g} in slow circles'], [75, 250, 'Pour to {g}']];
  it('is one recipe, whichever comes first', () => {
    const list = one('What you need\n15g coffee, ground medium-fine\n250g water, just off the boil (96°C)\nHario V60 02 and paper\nMethod\n1. Rinse the filter paper and warm the server.\n2. Add the coffee and make a small well.\n3. 0:00 Pour 45g of water and give it a swirl.\n4. 0:45 Pour up to 150g in slow circles.\n5. 1:15 Pour up to 250g.\n6. Give the brewer a gentle swirl.\n7. The drawdown should finish around 3:00.');
    expect(list).toMatchObject({ dose_g: 15, out_g: 250, temp_c: 96, time_s: [180, 180], gear: 'Hario V60', grind: 'medium-fine' });
    expect(list.steps.map((s) => [s.at_s, s.to_g, s.say])).toEqual(steps);
    const table = one('| Time | Water | What to do |\n|---|---|---|\n| 0:00 | 50 g | Bloom, swirl |\n| 0:45 | 150 g | Pour in circles |\n| 1:15 | 250 g | Pour in the centre |\n| 3:00 | | Done |\n\n15 g coffee, 250 g water, 96 °C');
    expect(table).toMatchObject({ dose_g: 15, out_g: 250, temp_c: 96, time_s: [180, 180] });
    expect(table.steps.map((s) => [s.at_s, s.to_g, s.say])).toEqual([[0, 50, 'Bloom with {g}, swirl'], [45, 150, 'Pour in circles to {g}'], [75, 250, 'Pour in the centre to {g}']]);
  });
  it('names its brewer on a line of its own', () => {
    expect(one('14 grams of coffee, 200 grams of water (93C), 25 clicks on the Comandante grinder. Hario Switch, valve closed.')).toMatchObject({ dose_g: 14, out_g: 200, temp_c: 93, gear: 'Hario Switch', grind: '25 clicks on the Comandante grinder' });
    expect(parseRecipes('V60: 94 °C, 3:00\nSwitch: 96 °C, 2:30').map((r) => [r.gear, r.temp_c])).toEqual([['V60', 94], ['Switch', 96]]);
  });
  it('goes on from a pour that says how long it takes', () => {
    const page = one('Coffee: 30g\nWater: 500g\nWater temp: 100°C\nTime: 3:30 - 4:00\n\nStart the timer and add 60g of water, making sure all the coffee is wet. Swirl.\nAt 45 seconds, pour up to 300g over 30 seconds.\nThen pour the remaining 200g over 30 seconds.\nStir and swirl.');
    expect(page).toMatchObject({ dose_g: 30, out_g: 500, temp_c: 100, time_s: [210, 240] });
    expect(page.steps.map((s) => [s.at_s, s.to_g, s.say])).toEqual([[0, 60, 'Start the timer and pour to {g}, making sure all the coffee is wet'], [45, 300, 'Pour to {g} over 30 seconds'], [75, 500, 'Then pour to {g} over 30 seconds']]);
  });
  it('has a time for all of it and one for the bloom', () => {
    expect(one('Dose 15 g | Water 250 g | 94 °C\nBloom: 45 g, 45 s\nFirst pour: to 150 g\nSecond pour: to 250 g\nTotal: 3:00')).toMatchObject({ dose_g: 15, out_g: 250, time_s: [180, 180], steps: [] });
    expect(one('Dose 15 g | Water 250 g | 94 °C\nBloom: 45 g, 45 s').time_s).toBeNull();
  });
  it('can hold its temperature in the pours', () => {
    expect(one('Hario Switch, 20 g coffee, 280 g water\n0:00 Switch open: pour 60 g at 90 °C\n0:30 pour to 120 g\n1:15 Close the switch and pour to 280 g (70 °C)\n1:45 Open the switch\n3:00 Finish')).toMatchObject({ temp_c: 90, time_s: [180, 180], gear: 'Hario Switch' });
  });
});

describe('the pours', () => {
  it('that add up are counted on', () => {
    expect(one(`V60 recipe
15g coffee
250g water at 96°C
Medium-fine grind
1. 0:00 - Bloom with 50 g water, swirl
2. 0:45 - Pour 100 g
3. 1:15 - Pour another 100 g of water in circles
4. 2:45 - Drawdown finished`)).toMatchObject({
      dose_g: 15, out_g: 250, temp_c: 96, grind: 'Medium-fine', time_s: [165, 165],
      steps: [{ at_s: 0, to_g: 50, say: 'Bloom with {g}, swirl' }, { at_s: 45, to_g: 150, say: 'Pour to {g}' }, { at_s: 75, to_g: 250, say: 'Pour to {g} in circles' }],
    });
  });
  it('that add up do so without a total, too', () => {
    expect(one('V60, 15 g coffee, 94 °C\n0:00 Pour 60 g\n0:40 Pour 60 g\n1:20 Add 120 g')).toMatchObject({ out_g: 240, steps: [{ to_g: 60 }, { to_g: 120 }, { to_g: 240, say: 'Pour to {g}' }] });
    expect(one('V60, 15 g coffee, 94 °C\n0:00 Pour 40 g\n0:40 Pour 80 g\n1:20 Pour 120 g')).toMatchObject({ out_g: 240 });
  });
  it('can be what the scale shows', () => {
    expect(pours('15 g, 250 g\n0:00 50g\n0:45 | 150g\n1:20 | 250g')).toEqual([[0, 50, 'Pour to {g}'], [45, 150, 'Pour to {g}'], [80, 250, 'Pour to {g}']]);
    expect(pours('15 g, 250 g\n0:00 Bloom 50 g\n0:45 Pour 100 g (150 g total)\n1:20 Pour 100 g = 250 g')).toEqual([[0, 50, 'Bloom with {g}'], [45, 150, 'Pour to {g}'], [80, 250, 'Pour to {g}']]);
  });
  it('can have their times elsewhere', () => {
    const steps = [[0, 45, 'Bloom with {g} for 45 seconds'], [45, 150, 'Pour to {g}'], [80, 250, 'Pour to {g}']];
    expect(one('15 g coffee, 250 g water. Bloom with 45 g for 45 seconds. At 0:45, pour to 150 g, and at 1:20 pour to 250 g. Total brew time 3:00.')).toMatchObject({ time_s: [180, 180], steps: steps.map(([at_s, to_g, say]) => ({ at_s, to_g, say })) });
    expect(pours('15 g, 250 g\nBloom with 45 g for 45 seconds\nPour to 150 g at 0:45\nPour to 250 g (1:20)')).toEqual(steps);
    expect(one('15 g, 250 g. 0:00 Bloom with 45 g for 45 seconds. 0:45 pour to 150 g; 1:20 pour to 250 g. Total time 3:00')).toMatchObject({ time_s: [180, 180], steps: steps.map(([at_s, to_g, say]) => ({ at_s, to_g, say })) });
    expect(pours('1:16, 15 g\n0:00 - 45 g\n0:45 - 150 g\n1:16 - 240 g')).toEqual([[0, 45, 'Pour to {g}'], [45, 150, 'Pour to {g}'], [76, 240, 'Pour to {g}']]);
    expect(pours('15 g, 250 g\n0:00\nPour to 45 g\n0:45\nPour to 150 g\n1:20\nPour to 250 g\n3:00').map(([at]) => at)).toEqual([0, 45, 80]);
  });
  it('have at most a line of words, and one step for each time', () => {
    const [[, , say], second] = pours('15 g, 250 g\n0:00 Pour 45 g of water over the 15 g of coffee in slow circles, from the middle to the edge and back, so all of it gets wet\n0:45 Pour to 250 g\n0:45 Swirl once');
    expect(say).toMatch(/^Pour to \{g\} over the coffee in slow circles/);
    expect(String(say).length).toBeLessThanOrEqual(90);
    expect(second).toEqual([45, 250, 'Pour to {g}, then swirl once']);
  });
  it('come in the order of the clock, or not at all', () => {
    expect(pours('15 g, 250 g\n0:00 Pour to 45 g\n1:20 Pour to 250 g\n0:45 Pour to 150 g').map(([at]) => at)).toEqual([0, 45, 80]);
    expect(pours('15 g, 250 g\n0:45 Pour to 45 g\n0:30 Pour to 150 g\n0:20 Pour to 250 g')).toEqual([]);
    expect(pours('15 g, 250 g, 94 °C\n0:45 Pour to 150 g\n1:20 Pour to 250 g')).toEqual([]); // no bloom, so the start isn't known
  });
  it('say what the valve does', () => {
    expect(one('Hario Switch, 20 g coffee, 300 g water, 92 °C\n0:00 Close the switch, pour 50 g\n0:45 Pour to 300 g\n2:30 Open the switch and let it drain\n3:30 Drawdown done')).toMatchObject({
      gear: 'Hario Switch', time_s: [210, 210], steps: [{ at_s: 0, to_g: 50, say: 'Close the switch, pour to {g}', valve: 'closed' }, { at_s: 45, to_g: 300, valve: null }, { at_s: 150, to_g: null, say: 'Open the switch and let it drain', valve: 'open' }],
    });
    expect(one('Clever, 15 g, 250 g\n0:00 Pour to 250 g\n2:00 Place it on the server\n3:00 Finish')).toMatchObject({ time_s: [180, 180], steps: [{ valve: null }, { at_s: 120, valve: 'open' }] });
    expect(one('Clever, 15 g, 250 g\n0:00 Pour to 250 g\n2:00 Let it drain')).toMatchObject({ steps: [{ valve: null }, { at_s: 120, valve: 'open' }] });
  });
  it('are not over before the last one', () => {
    expect(one(`${FILTER.replace('2:45-3:15', '1:00')}`).time_s).toBeNull();
  });
  it('of an espresso are its notes', () => {
    expect(one('Espresso: 18 g in, 45 g out\n0:00 Pre-infuse at 3 bar\n0:10 Ramp to 9 bar')).toMatchObject({ steps: [], time_s: null, notes: '0:00 Pre-infuse at 3 bar. 0:10 Ramp to 9 bar' });
  });
});

it('gives the engine a recipe it can use', () => {
  const rule = filterRule({ ...one(FILTER), id: 'x', added_at: '2026-12-23T00:00:00.000Z' });
  expect(rule).toMatchObject({ dose_g: 15, water_g: 250, target_total: '2:45-3:15', found: { temp_c: 94, on_dial: 8.7, method: 'theirs' } });
  expect(rule.steps!.map((s) => s.to_g)).toEqual([45, 150, 250]);
});
