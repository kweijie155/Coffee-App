import { describe, expect, it } from 'vitest';
import { espressoFound, hybridFound, switchFound, v60Found } from '../engine/testRecipes';
import { parseRecipes } from './recipe';
import { recipeLine, recipeText } from './recipeText';

describe('a recipe written out', () => {
  const read = ({ id: _, added_at: __, ...rest }: typeof v60Found) => rest;
  it('reads back as the same recipe', () => {
    const full = { ...v60Found, url: 'https://example.com/brew-guide', why: 'Their own recipe for this coffee.', notes: 'Good after two weeks.' };
    const all = [full, switchFound, hybridFound, espressoFound,
      { ...espressoFound, dose_g: null, out_g: null, ratio: 2.4, time_s: [28, 32] as [number, number], from_first_drip: true, fit: 'similar_coffee' as const, grinder: 'EK43', grind: '2.5' },
      { ...v60Found, fit: 'method' as const, out_g: null, ratio: 16.7, steps: [], temp_c: 92.5 }, { ...v60Found, by: '', fit: 'this_roaster' as const, time_s: [180, 180] as [number, number] }];
    for (const r of all) expect(parseRecipes(recipeText(r)), recipeText(r)).toEqual([read(r)]);
    expect(parseRecipes(all.map(recipeText).join('\n\n'))).toEqual(all.map(read));
  });
  it('is plain enough to read', () => {
    expect(recipeText(v60Found)).toBe(`Recipe: Filter
By: Paper Boat Roasters
For: this coffee
Brewer: Hario V60 02
Coffee: 15 g
Water: 250 g
Temperature: 94 C
Grinder: Comandante C40
Grind: 24 clicks
Time: 2:45-3:15
0:00 Pour to 45 g and swirl
0:45 Pour to 150 g
1:20 Pour to 250 g
1:50 Swirl gently`);
    expect(recipeText(switchFound)).toContain('0:00 Close the valve and pour to 50 g\n0:30 Pour to 250 g\n2:30 Open the valve');
  });
});

describe('a recipe in one line', () => {
  it('holds what they say, in their numbers', () => {
    expect(recipeLine({ ...espressoFound, time_s: [28, 32] })).toBe('18 g to 42 g, 28-32 s, 93 °C');
    expect(recipeLine(v60Found)).toBe('15 g to 250 g, 2:45-3:15, 94 °C');
    expect(recipeLine({ ...espressoFound, dose_g: null, out_g: null, ratio: 2.4, temp_c: null, time_s: [30, 30] })).toBe('1:2.4, 30 s');
    expect(recipeLine({ ...v60Found, out_g: null, ratio: 16.7, time_s: [180, 180] })).toBe('15 g, 1:16.7, 3:00, 94 °C');
    expect(recipeLine({ ...v60Found, dose_g: null, time_s: null, temp_c: null })).toBe('250 g of water');
  });
});
