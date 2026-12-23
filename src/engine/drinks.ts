import { pyRound } from './round';
import { defaultRules, type DrinkPreset, type Rules } from './rules';
import type { FlushLevel, RoastClass } from './types';

export const DRINK_TYPES = ['straight', 'flat_white', 'latte', 'cappuccino', 'iced_latte', 'iced_americano'] as const;
export type DrinkType = (typeof DRINK_TYPES)[number];

// Milk is steamed for these, so the next shot counts as idle (after_steaming).
export function isSteamedMilk(drink: DrinkType, rules: Rules = defaultRules): boolean {
  return drink !== 'straight' && rules.esp.drink_presets[drink].milk_temp_c !== undefined;
}

export interface DrinkTarget {
  ratio_range: [number, number];
  yield_g: number; // the middle of the range, used as the target for this shot
  yield_range_g: [number, number];
  milk_g?: number[];
  milk_temp_c?: number[];
  cold_milk_g?: number[];
  cold_water_g?: number[];
  ice_g?: number[];
  flush_level?: FlushLevel; // set only when the drink overrides the recipe's
  warning?: string;
  tag: string;
}

// What a drink changes about the shot: a yield range for this dose, plus milk
// or ice (11). Null for a straight espresso, which uses the recipe as it is.
export function drinkTarget(
  drink: DrinkType,
  doseG: number,
  roast: RoastClass,
  rules: Rules = defaultRules,
): DrinkTarget | null {
  if (drink === 'straight') return null;
  const presets = rules.esp.drink_presets;
  const preset: DrinkPreset = presets[drink];
  const light = presets.light_roast_in_milk;
  const isLight = light.applies_to_roast.includes(roast) && light.applies_to_drinks.includes(drink);
  // Milk and ice never make a dark roast longer than that roast goes.
  const longest = presets.dark_roast_in_drinks.applies_to_roast.includes(roast) ? rules.esp.roast_baselines[roast].ratio_range[1] : Infinity;
  const [lo, hi] = (isLight ? light.ratio_range : preset.ratio_range).map((r) => Math.min(r, longest));
  return {
    ratio_range: [lo, hi],
    yield_g: pyRound((doseG * (lo + hi)) / 2),
    yield_range_g: [pyRound(doseG * lo), pyRound(doseG * hi)],
    milk_g: preset.milk_g,
    milk_temp_c: preset.milk_temp_c,
    cold_milk_g: preset.cold_milk_g,
    cold_water_g: preset.cold_water_g,
    ice_g: preset.ice_g,
    ...(isLight ? { flush_level: light.flush_level, warning: light.warning } : {}),
    tag: isLight ? light.tag : presets.tag,
  };
}
