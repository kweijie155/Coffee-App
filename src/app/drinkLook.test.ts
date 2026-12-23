import { describe, expect, it } from 'vitest';
import { defaultRules, DRINK_TYPES, drinkTarget } from '../engine';
import { drinkLook } from './drinkLook';

const look = (drink: (typeof DRINK_TYPES)[number], yieldG = 36) => drinkLook(drink, yieldG, drinkTarget(drink, 18, 'medium'));
const middle = ([lo, hi]: number[]) => (lo + hi) / 2;
const { drink_presets: presets } = defaultRules.esp;

describe('what a drink looks like', () => {
  it('is only coffee when it is straight', () => {
    expect(look('straight')).toEqual({ glass: 'small', layers: [{ what: 'coffee', from: 0, part: 1 }], foam: 'none', ice: false });
  });

  it('has the coffee first, then as much milk as the rules say', () => {
    const milk = middle(presets.flat_white.milk_g!);
    const { layers, glass, foam } = look('flat_white', 40);
    expect(glass).toBe('cup');
    expect(foam).toBe('thin');
    expect(layers.map((l) => l.what)).toEqual(['coffee', 'milk']);
    expect(layers[0].part).toBeCloseTo(40 / (40 + milk));
    expect(layers[1].from).toBeCloseTo(layers[0].part);
  });

  it('shows more milk in a latte than in a flat white, and thicker foam on a cappuccino', () => {
    expect(look('latte').layers[1].part).toBeGreaterThan(look('flat_white').layers[1].part);
    expect(look('latte').glass).toBe('tall');
    expect(look('cappuccino').foam).toBe('thick');
  });

  it('pours an iced drink the other way round, over ice', () => {
    expect(look('iced_latte')).toMatchObject({ glass: 'tall', foam: 'none', ice: true, layers: [{ what: 'milk' }, { what: 'coffee' }] });
    expect(look('iced_americano')).toMatchObject({ glass: 'tall', ice: true, layers: [{ what: 'water' }, { what: 'coffee' }] });
  });

  it('fills the glass, whatever the drink', () => {
    for (const drink of DRINK_TYPES) {
      const { layers } = look(drink);
      expect(layers.reduce((sum, l) => sum + l.part, 0)).toBeCloseTo(1);
      expect(layers[0].from).toBe(0);
    }
  });
});
