// Names shown on screen for the values the rules use.
import { createElement, type ReactNode } from 'react';
import { defaultRules, type Drawdown, type DrinkType, type FlushLevel, type Process, type RoastClass, type Rules, type Taste, type TasteFlag, type TasteWord } from '../engine';
import { basketRating } from '../storage/bags';
import type { Bean, Roaster, Settings } from '../storage/types';
import { MARKET_NAMES } from './markets';

export const KIND = { espresso: 'Espresso', filter: 'Filter' };
export const ROAST: Record<RoastClass, string> = {
  very_light: 'Very light', light: 'Light', medium_light: 'Medium-light', medium: 'Medium', medium_dark: 'Medium-dark', dark: 'Dark',
};
export const PROCESS: Record<Process, string> = {
  washed: 'Washed', natural: 'Natural', honey: 'Honey', experimental: 'Experimental', wet_hulled: 'Wet-hulled',
};
export const DRINK: Record<DrinkType, string> = {
  straight: 'Straight', flat_white: 'Flat white', latte: 'Latte', cappuccino: 'Cappuccino', iced_latte: 'Iced latte', iced_americano: 'Iced americano',
};
export const FLUSH: Record<FlushLevel, string> = { hot: 'Hot', standard: 'Standard', cool: 'Cool' };
// The taste words live in docs/knowledge-bank/data/tasting.json.
export const { extraction: EXTRACTION, strength: STRENGTH } = defaultRules.tasting;
export const FLAG = defaultRules.tasting.flags as Record<TasteFlag, string>;
// What tells the two ends of each taste row apart, shown under the row.
export interface ScaleEnd { label: string; cue: string }
const cue = (label: string): ScaleEnd => {
  const { when } = defaultRules.tasting.help_table.find((h) => h.label === label)!;
  return { label, cue: when[0].toLowerCase() + when.slice(1) };
};
export const EXTRACTION_ENDS: [ScaleEnd, ScaleEnd] = [cue('Sour'), cue('Bitter')];
export const STRENGTH_ENDS: [ScaleEnd, ScaleEnd] = [{ label: 'Weak', cue: 'watery' }, { label: 'Intense', cue: 'thick and heavy' }];
export const TASTED_IN: Record<NonNullable<Taste['tasted_in']>, string> = { straight: 'Straight spoonful', milk: 'In the milk drink', iced: 'Iced' };
export const DRAWDOWN: Record<Drawdown, string> = { fast: 'Fast', normal: 'Normal', slow: 'Slow', stalled: 'Stalled' };
export const PAPER: Record<string, string> = {
  hario_tabbed: 'Hario V60, tabbed', cafec_traditional: 'Cafec Traditional', cafec_abaca_brown: 'Cafec Abaca, brown', cafec_t90: 'Cafec T-90',
  cafec_abaca_white: 'Cafec Abaca, white', sibarist_fast: 'Sibarist Fast', other: 'Another paper',
};
export const FEED = { slow: 'Slow, motor running', dump: 'All at once' };
export const MARKET = MARKET_NAMES;

// The engine's sentences, with each number kept on the same line as its unit.
export const unbroken = (text: string) => text.replace(/(\d) (?=(g|s|min|mm|ml|tsp|minutes|°C|RPM|steps?|days?)\b)/g, '$1\u00a0');
// The same, ready to show. A browser may end a line after the hyphen of "1-6
// steps", and then it reads as "grind 1", so a range gets a span that doesn't wrap.
export const sentence = (text: string): ReactNode =>
  unbroken(text).split(/(\d[\d.:]*-\d[\d.:]*(?:\u00a0\S+)?)/).map((part, i) => (i % 2 ? createElement('span', { key: i, className: 'nowrap' }, part) : part));
// A setting the way the dial is read: 1.30, not 1.3.
export const dial = (setting: number) => setting.toFixed(2);
export const range = (r: readonly number[], unit: string) => `${r[0]}-${r[1]}\u00a0${unit}`;

export const dayCount = (n: number) => `${n}\u00a0${n === 1 ? 'day' : 'days'}`;
export const daysAgo = (n: number) => (n < 1 ? 'today' : `${dayCount(n)} ago`);
export const timeOfDay = (iso: string) => new Date(iso).toLocaleTimeString('en-SG', { hour: 'numeric', minute: '2-digit' });
// 212 as "3:32"
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

// The flush in a few words, to read from a step away. The full instruction and
// the reason for it are shown under it. The \u00a0 spaces don't break, so a
// number stays with its unit.
export function flushBrief(level: FlushLevel, title: string): string {
  const t = defaultRules.esp.tca_mapping;
  const { extra_s } = t.flush_levels[level];
  return `${title}${extra_s ? `, then\u00a0${extra_s}\u00a0s\u00a0more` : ''}. Wait\u00a0${t.rebound_wait_s}\u00a0s.`;
}

const word = (scale: TasteWord[], value: number) => scale.find((w) => w.value === value)?.label ?? '';
export function tasteWords(taste: Taste | null): string {
  if (!taste) return 'Choked, not tasted';
  const extraction = word(EXTRACTION, taste.extraction);
  return taste.strength === 0 ? extraction : `${extraction}, ${word(STRENGTH, taste.strength).toLowerCase()}`;
}

// With what else K noticed: "Balanced. Drying".
export const tasteLine = (taste: Taste | null) => [tasteWords(taste), taste?.flags?.map((f) => FLAG[f]).join(', ')].filter(Boolean).join('. ');

// Which side it leaned to, for the colour of its bead. '' is neither: not tasted, or
// something else was off.
export const feel = (t: Taste | null) => (!t ? '' : t.extraction < 0 ? 'sour' : t.extraction > 0 ? 'bitter' : t.strength === 0 && !t.flags?.length ? 'balanced' : '');
// One short word, for where there is no room for more: the first thing to put right.
export function tasteBrief(t: Taste | null): string {
  if (!t) return 'Choked';
  if (t.extraction === 0 && t.strength !== 0) return word(STRENGTH, t.strength);
  return t.extraction === 0 && t.flags?.length ? FLAG[t.flags[0]] : word(EXTRACTION, t.extraction);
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
  filter_same_coffee: 'Your last recipe for this coffee', filter_other_paper: 'Your anchor for another paper',
  recipe_ratio: 'The recipe\'s ratio', recipe_dose: 'The recipe\'s dose', recipe_temp: 'The recipe\'s temperature', recipe_time: 'The recipe\'s time', recipe_grind: 'The recipe\'s grinder setting',
  finest_setting: 'Finest safe setting', filter_temp_limits: 'Temperature limits', filter_rpm: 'Filter RPM', filter_temp_decaf: 'Decaf water temperature',
};

// A plain name for a rule in "How this was worked out".
export function ruleName(id: string, rules: Rules = defaultRules): string {
  if (RULES[id]) return RULES[id];
  const roast = (key: string) => ROAST[key as RoastClass];
  const process = (key: string) => PROCESS[key as Process];
  const rest = (prefix: string) => (id.startsWith(prefix) ? id.slice(prefix.length) : null);
  const baseline = rest('baseline_');
  if (baseline) return `${roast(baseline)} roast`;
  const recipe = rest('filter_recipe_');
  if (recipe) return rules.fil.recipes.find((r) => r.id === recipe)?.name ?? recipe;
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

// The coffee comes first: two bags from one roaster share the rest, and a long
// line is cut off at the end.
export function bagNames(bean: Bean | undefined, roasters: Roaster[]): { coffee: string; roaster?: string } {
  if (!bean) return { coffee: 'Unknown coffee' };
  const roaster = roasters.find((r) => r.id === bean.roaster_id)?.name;
  const coffee = bean.coffee_name || bean.origin_country;
  return coffee ? { coffee, roaster } : { coffee: roaster || 'Unnamed coffee' };
}

export function bagTitle(bean: Bean | undefined, roasters: Roaster[]): string {
  const { coffee, roaster } = bagNames(bean, roasters);
  return roaster ? `${coffee}, ${roaster}` : coffee;
}
