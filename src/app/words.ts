// Names shown on screen for the values the rules use.
import { defaultRules, type DrinkType, type FlushLevel, type Process, type RoastClass, type Taste, type TasteFlag, type TasteWord } from '../engine';
import { basketRating } from '../storage/bags';
import type { Bean, Roaster, Settings } from '../storage/types';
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
// The taste words live in docs/knowledge-bank/data/tasting.json.
export const { extraction: EXTRACTION, strength: STRENGTH } = defaultRules.tasting;
export const FLAG = defaultRules.tasting.flags as Record<TasteFlag, string>;
export const TASTED_IN: Record<NonNullable<Taste['tasted_in']>, string> = { straight: 'Straight spoonful', milk: 'In the milk drink', iced: 'Iced' };
export const FEED = { slow: 'Slow, motor running', dump: 'All at once' };
export const MARKET = MARKET_NAMES;

export const range = (r: readonly number[], unit: string) => `${r[0]}-${r[1]} ${unit}`;

export function tasteWords(taste: Taste | null): string {
  if (!taste) return 'Choked, not tasted';
  const word = (scale: TasteWord[], value: number) => scale.find((w) => w.value === value)?.label ?? '';
  const extraction = word(EXTRACTION, taste.extraction);
  return taste.strength === 0 ? extraction : `${extraction}, ${word(STRENGTH, taste.strength).toLowerCase()}`;
}

export function basketWords(s: Settings): string {
  const known = [s.basket_rated_g !== null && `${s.basket_rated_g} g stamped on it`, s.max_dose_passing_coin_test_g !== null && `${s.max_dose_passing_coin_test_g} g by the coin test`].filter(Boolean);
  if (known.length === 0) return 'size not known';
  return known.length === 1 ? String(known[0]) : `${known.join(', ')}. Recipes use ${basketRating(s)} g`;
}

const RULES: Record<string, string> = {
  washed: 'Washed process', washed_high_altitude: 'Washed, grown high', natural: 'Natural process', honey: 'Honey process',
  experimental: 'Experimental process', wet_hulled: 'Wet-hulled process', altitude_high: 'Grown high', altitude_low: 'Grown low', decaf: 'Decaf',
  robusta_or_liberica: 'Robusta, liberica or excelsa', frozen: 'Ground from frozen', overlap_damping: 'Printed roast level', aging_model: 'Bag age',
  minus_anchor_context: 'The bag your anchor was set on', grind_offset_cap: 'Largest grind change allowed', dose_rules: 'Basket size',
  yield_tolerance: 'Yield range', time_window_model: 'Time for this yield', tca_mapping: 'TCA preset and flush', min_rest_days: 'Rest after roasting',
  dialed_offset: 'Your shots of this bag', similar_coffee: 'The closest coffee you dialed in', preferred_ratio: 'The ratio you like', window_centre: 'Time of your balanced shots',
  sensitivity_model: 'How your grinder responds', learned_aging: 'How this bag ages',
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

export function bagTitle(bean: Bean | undefined, roasters: Roaster[]): string {
  if (!bean) return 'Unknown coffee';
  const roaster = roasters.find((r) => r.id === bean.roaster_id)?.name;
  const coffee = bean.coffee_name || bean.origin_country;
  return [roaster, coffee].filter(Boolean).join(', ') || 'Unnamed coffee';
}
