import { describe, expect, it } from 'vitest';
import { drinkTarget, isSteamedMilk } from './drinks';

describe('drinkTarget', () => {
  it('leaves a straight espresso alone', () => {
    expect(drinkTarget('straight', 18, 'medium')).toBeNull();
  });
  it('gives the yield range for this dose, with milk grams and temperature', () => {
    expect(drinkTarget('flat_white', 18, 'medium')).toMatchObject({ yield_g: 32, yield_range_g: [29, 36], milk_g: [100, 130], milk_temp_c: [55, 60] });
    expect(drinkTarget('iced_latte', 18, 'medium')).toMatchObject({ yield_range_g: [27, 36], ice_g: [100, 150], cold_milk_g: [150, 200] });
  });
  it('never makes a dark roast longer than that roast goes', () => {
    // Dark goes up to 1:1.8, medium-dark up to 1:2.0.
    expect(drinkTarget('latte', 18, 'dark')).toMatchObject({ ratio_range: [1.8, 1.8], yield_g: 32 });
    expect(drinkTarget('flat_white', 18, 'dark')).toMatchObject({ ratio_range: [1.6, 1.8], yield_g: 31 });
    expect(drinkTarget('iced_americano', 18, 'dark')?.yield_g).toBe(32);
    expect(drinkTarget('latte', 18, 'medium_dark')).toMatchObject({ ratio_range: [1.8, 2], yield_g: 34 });
    expect(drinkTarget('latte', 18, 'medium')).toMatchObject({ ratio_range: [1.8, 2.2], yield_g: 36 });
  });
  it('keeps light roasts longer and hotter in milk, with a warning', () => {
    expect(drinkTarget('latte', 18, 'light')).toMatchObject({ yield_range_g: [36, 41], flush_level: 'hot', warning: expect.stringMatching(/floral/) });
    expect(drinkTarget('iced_americano', 18, 'light')?.warning).toBeUndefined(); // no milk in it
    expect(drinkTarget('latte', 18, 'medium_light')?.flush_level).toBeUndefined();
  });
});

describe('isSteamedMilk', () => {
  it('counts only drinks with hot milk', () => {
    expect(['straight', 'flat_white', 'latte', 'cappuccino', 'iced_latte', 'iced_americano'].filter((d) => isSteamedMilk(d as 'latte'))).toEqual(['flat_white', 'latte', 'cappuccino']);
  });
});
