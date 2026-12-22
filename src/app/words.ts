// Names shown on screen for the values the rules use.
import { defaultRules, type DrinkType, type FlushLevel, type Process, type RoastClass, type Taste, type TasteFlag } from '../engine';
import { MARKET_NAMES } from './markets';

export const ROAST: Record<RoastClass, string> = {
  very_light: 'Very light', light: 'Light', medium_light: 'Medium-light', medium: 'Medium', medium_dark: 'Medium-dark', dark: 'Dark',
};
export const PROCESS: Record<Process, string> = {
  washed: 'Washed', natural: 'Natural', honey: 'Honey', experimental: 'Experimental (anaerobic, co-ferment...)', wet_hulled: 'Wet-hulled',
};
export const PROCESS_SHORT: Record<Process, string> = { ...PROCESS, experimental: 'Experimental' };
export const DRINK: Record<DrinkType, string> = {
  straight: 'Straight', flat_white: 'Flat white', latte: 'Latte', cappuccino: 'Cappuccino', iced_latte: 'Iced latte', iced_americano: 'Iced americano',
};
export const FLUSH: Record<FlushLevel, string> = { hot: 'Hot', standard: 'Standard', cool: 'Cool' };
export const EXTRACTION = ['Very sour', 'A bit sour', 'Balanced', 'A bit bitter', 'Very bitter'];
export const STRENGTH = ['Weak', 'A bit weak', 'Just right', 'A bit intense', 'Intense'];
export const FLAG: Record<TasteFlag, string> = {
  sour_and_bitter: 'Sour and bitter', drying: 'Drying', vegetal: 'Vegetal', harsh: 'Harsh', salty: 'Salty', stale: 'Stale',
};
export const TASTED_IN: Record<NonNullable<Taste['tasted_in']>, string> = { straight: 'Straight spoonful', milk: 'In the milk drink', iced: 'Iced' };
export const FEED = { slow: 'Slow, motor running', dump: 'All at once' };
export const MARKET = MARKET_NAMES;

export const range = (r: readonly number[], unit: string) => `${r[0]}-${r[1]} ${unit}`;

export function tasteWords(taste: Taste | null): string {
  if (!taste) return 'Choked, not tasted';
  const extraction = EXTRACTION[taste.extraction + 2];
  return taste.strength === 0 ? extraction : `${extraction}, ${STRENGTH[taste.strength + 2].toLowerCase()}`;
}

const RULES: Record<string, string> = {
  washed: 'Washed process', washed_high_altitude: 'Washed, grown high', natural: 'Natural process', honey: 'Honey process',
  experimental: 'Experimental process', wet_hulled: 'Wet-hulled process', altitude_high: 'Grown high', altitude_low: 'Grown low', decaf: 'Decaf',
  robusta_or_liberica: 'Robusta, liberica or excelsa', frozen: 'Ground from frozen', overlap_damping: 'Printed roast level', aging_model: 'Bag age',
  minus_anchor_context: 'The bag your anchor was set on', grind_offset_cap: 'Largest grind change allowed', dose_rules: 'Basket size',
  yield_tolerance: 'Yield range', time_window_model: 'Time for this yield', tca_mapping: 'TCA preset and flush', min_rest_days: 'Rest after roasting',
  finest_setting: 'Finest safe setting', filter_temp_limits: 'Temperature limits', filter_rpm: 'Filter RPM', filter_temp_decaf: 'Decaf water temperature',
};

// A plain name for a rule in "How this was worked out".
export function ruleName(id: string): string {
  if (RULES[id]) return RULES[id];
  const roast = (key: string) => ROAST[key as RoastClass];
  const process = (key: string) => PROCESS_SHORT[key as Process];
  const rest = (prefix: string) => (id.startsWith(prefix) ? id.slice(prefix.length) : null);
  const baseline = rest('baseline_');
  if (baseline) return `${roast(baseline)} roast`;
  const recipe = rest('filter_recipe_');
  if (recipe) return defaultRules.fil.recipes.find((r) => r.id === recipe)?.name ?? recipe;
  const temp = rest('filter_temp_');
  if (temp) return `Water for ${(roast(temp) ?? process(temp) ?? temp).toLowerCase()} coffee`;
  if (id.startsWith('filter_brewer_')) return 'Your brewer';
  const band = rest('filter_grind_altitude_');
  if (band) return `Grown at ${band} altitude`;
  const grind = rest('filter_grind_');
  if (grind) return `Grind for ${(roast(grind) ?? process(grind) ?? grind).toLowerCase()} coffee`;
  return id.replaceAll('_', ' ');
}

export const TAG: Record<string, string> = {
  sourced: 'Sourced', consensus: 'Consensus', heuristic: 'Rule of thumb', sourced_direction: 'Sourced direction', learned: 'Learned from you',
};
