import { defaultRules, type DrinkTarget, type DrinkType, type Rules } from '../engine';

// What a drink looks like: the glass, and what is in it from the bottom up. How
// much of each comes from the rules, so the picture shows the drink K is about to
// make. src/ui/DrinkPicture.tsx draws it.
export interface Layer {
  what: 'coffee' | 'milk' | 'water';
  from: number; // where it starts, as a part of all that is in the glass
  part: number; // how much of that it is
}
export interface DrinkLook {
  glass: 'small' | 'cup' | 'tall';
  layers: Layer[];
  foam: 'none' | 'thin' | 'thick';
  ice: boolean;
}

const TALL = 1.5; // times as much milk as the smallest milk drink has: it gets the tall glass
const middle = (range: number[] | undefined) => (range ? (range[0] + range[1]) / 2 : 0);

export function drinkLook(drink: DrinkType, yieldG: number, target: DrinkTarget | null, rules: Rules = defaultRules): DrinkLook {
  if (drink === 'straight' || !target) return { glass: 'small', layers: [{ what: 'coffee', from: 0, part: 1 }], foam: 'none', ice: false };
  const hotMilk = middle(target.milk_g);
  const ice = target.ice_g !== undefined;
  const presets = rules.esp.drink_presets;
  const least = Math.min(...[presets.flat_white, presets.latte, presets.cappuccino].map((p) => middle(p.milk_g)));
  // Hot milk goes onto the coffee. In an iced drink the coffee goes on last.
  const poured: [Layer['what'], number][] = hotMilk
    ? [['coffee', yieldG], ['milk', hotMilk]]
    : [target.cold_milk_g ? ['milk', middle(target.cold_milk_g)] : ['water', middle(target.cold_water_g)], ['coffee', yieldG]];
  const all = poured.reduce((sum, [, g]) => sum + g, 0);
  let from = 0;
  const layers = poured.map(([what, g]) => {
    const layer = { what, from, part: g / all };
    from += layer.part;
    return layer;
  });
  return {
    glass: ice || hotMilk >= TALL * least ? 'tall' : 'cup',
    layers,
    foam: ice ? 'none' : presets[drink].foam === 'thicker' ? 'thick' : 'thin',
    ice,
  };
}
