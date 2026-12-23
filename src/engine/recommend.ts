import { prepareBean } from './bean';
import { espresso } from './espresso';
import { ruleActions } from './feedback';
import { filterRecipe, type OwnRecipe } from './filter';
import { defaultRules, type Rules } from './rules';
import type { AnchorContext, BeanInput, EspressoRecipe, EspressoSource, FilterRecipe, Learned, TraceEntry } from './types';

// The five tags the Recommendation schema allows (data/schemas.json).
export const TRACE_TAGS = ['sourced', 'consensus', 'heuristic', 'sourced_direction', 'learned'] as const;
export type TraceTag = (typeof TRACE_TAGS)[number];

// The JSON's tags say more than these five. A tag keeps its claim only when its
// first word is exactly one of the five, as in "sourced: Rao 2024". Anything
// that mentions heuristic, or has a longer first word such as "sourced_ratio"
// or "consensus_direction", shows as heuristic: better to understate a rule's
// confidence than to overstate it. The original is kept as tag_detail.
export function normaliseTag(raw: string): TraceTag {
  if (raw.includes('heuristic')) return 'heuristic';
  const firstWord = raw.match(/^[a-z_]+/i)?.[0];
  return TRACE_TAGS.find((tag) => tag === firstWord) ?? 'heuristic';
}

export interface UserProfile {
  espresso_anchor?: number | null;
  anchor_context?: AnchorContext | null;
  espresso_source?: EspressoSource | null; // a recipe from elsewhere
  filter_anchor?: number | null;
  filter_prior?: number | null; // another paper's anchor
  filter_again?: OwnRecipe | null; // from another bag of the same coffee
  filter_recipe_id: string;
  basket_rated_g?: number | null;
  chirp_point?: number | null;
  feed_method?: FeedMethod;
  espresso_rpm?: number | null; // null when K hasn't said; there is no sourced default
  learned?: Learned; // about this bag, from the shot log
}

export type FeedMethod = 'slow' | 'dump';

// One rule behind the result, and which recipe it shaped.
export interface RecommendationTraceEntry {
  recipe: 'espresso' | 'filter';
  rule_id: string;
  tag: TraceTag;
  tag_detail: string; // the tag as the JSON has it
  effect: string; // what the rule did, in plain words
}

// The espresso recipe plus how to pull it and which way to move afterwards.
export interface EspressoCard extends Omit<EspressoRecipe, 'rule_trace'> {
  grind_rpm: number | null;
  feed_method: FeedMethod;
  if_fast: string;
  if_slow: string;
}

export interface Recommendation {
  bean_id?: string;
  created_at: string;
  days_off_roast: number | null;
  rest_warning: string | null;
  espresso: EspressoCard;
  filter: Omit<FilterRecipe, 'rule_trace' | 'target_total'> & { target_total?: string };
  // How sure the roast level is (the bag's roast_confidence, 0 to 1). It says
  // nothing about how good the recipe is.
  confidence: number;
  // True when either anchor is missing. A recipe card should read the flag on
  // its own recipe instead (espresso.uncalibrated or filter.uncalibrated).
  uncalibrated: boolean;
  rule_trace: RecommendationTraceEntry[]; // the rules behind both recipes
}

function toTrace(recipe: RecommendationTraceEntry['recipe'], trace: TraceEntry[], rules: Rules): RecommendationTraceEntry[] {
  return trace.map((t) => ({
    recipe,
    rule_id: t.rule_id,
    tag: normaliseTag(t.tag),
    tag_detail: t.tag,
    effect: describeEffect(t, rules),
  }));
}

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
const range = (r: number[], unit: string) => `${r[0]}-${r[1]} ${unit}`;

// A trace entry's effect in plain words, for "How this was worked out".
export function describeEffect({ rule_id, effect: e }: TraceEntry, rules: Rules = defaultRules): string {
  if (rule_id === 'overlap_damping') {
    const o = rules.esp.overlap_rules;
    const percent = (n: number) => `${Math.round(n * 100)}%`;
    return (
      `the roast level is printed on the bag, so altitude counts for ${percent(o.altitude_grind_multiplier_if_roast_from_label_conf_ge.multiplier)} ` +
      `and the process's ratio and temperature for ${percent(o.process_temp_and_ratio_multiplier)}. The process's grind change stays whole`
    );
  }
  const steps = (n: number) => `${Math.abs(n)} ${Math.abs(n) === 1 ? 'step' : 'steps'} ${n < 0 ? 'finer' : 'coarser'}`;
  const parts: string[] = [];
  if (e.set_dose_g !== undefined) parts.push(`dose ${e.set_dose_g} g`);
  if (e.dose_g !== undefined) parts.push(`dose ${signed(e.dose_g)} g`);
  if (e.water_g !== undefined) parts.push(`water ${e.water_g} g`);
  if (e.set_ratio !== undefined) parts.push(`ratio 1:${e.set_ratio}`);
  if (e.ratio !== undefined) parts.push(`ratio ${signed(e.ratio)}`);
  // No decimal degrees: neither machine nor kettle can be set that finely (06).
  if (e.set_temp_c !== undefined) parts.push(`${Number.isInteger(e.set_temp_c) ? '' : 'about '}${Math.round(e.set_temp_c)} °C`);
  if (e.temp_c !== undefined) {
    const words = `${Math.abs(e.temp_c) < 1 ? 'slightly ' : ''}${e.temp_c > 0 ? 'hotter' : 'cooler'}`;
    parts.push(Number.isInteger(e.temp_c) ? `${signed(e.temp_c)} °C` : words);
  }
  if (e.grind_setting !== undefined) parts.push(`grind ${e.grind_setting}`);
  if (e.anchor_setting !== undefined) parts.push(`start from ${e.anchor_setting}`);
  if (e.set_grind_setting !== undefined) parts.push(`grind no finer than ${e.set_grind_setting}`);
  if (e.set_grind_steps !== undefined) parts.push(`grind ${steps(e.set_grind_steps)} than your anchor`);
  if (e.grind_steps !== undefined) parts.push(`grind ${steps(e.grind_steps)}`);
  if (e.yield_range_g) parts.push(`yield ${range(e.yield_range_g, 'g')}`);
  if (e.time_window_s) parts.push(`time ${range(e.time_window_s, 's')}`);
  if (e.tca_preset !== undefined) parts.push(`preset ${e.tca_preset}, flush level ${e.flush_level}`);
  if (e.min_rest_days !== undefined) parts.push(`rest at least ${e.min_rest_days} days`);
  if (e.rpm !== undefined) parts.push(`${e.rpm} RPM`);
  if (e.time_per_step !== undefined) parts.push(`one grind step changes the flow time by about ${Math.round(e.time_per_step * 100)}%`);
  if (e.drift_per_10_days !== undefined) parts.push(`${steps(e.drift_per_10_days)} for every 10 days of age`);
  return parts.length ? parts.join(', ') : 'no change for this bag';
}

// "If it runs faster than 29.5 s and tastes sour, grind 1-4 steps finer." The
// sizes come from the feedback rules themselves.
export function nextMoves(window: [number, number], rules: Rules = defaultRules): { if_fast: string; if_slow: string } {
  const sizes = (id: string) => {
    const rule = rules.esp.feedback_rules.find((r) => r.id === id);
    const action = rule && ruleActions(rule)[0];
    if (action?.kind !== 'grind_model') throw new Error(`Feedback rule "${id}" should size its grind change from the shot time`);
    return `${action.min}-${action.max} steps`;
  };
  return {
    if_fast: `Faster than ${window[0]} s and sour: grind ${sizes('fast_sour')} finer.`,
    if_slow: `Slower than ${window[1]} s and bitter: grind ${sizes('slow_bitter')} coarser.`,
  };
}

// The recipe part of the Recommendation schema in data/schemas.json, for one
// bag.
export function recommend(
  input: BeanInput,
  profile: UserProfile,
  now: Date,
  rules: Rules = defaultRules,
): Recommendation {
  const bean = prepareBean(input, rules);
  const { rule_trace: espressoTrace, ...espRecipe } = espresso(
    bean,
    {
      anchor: profile.espresso_anchor,
      anchorContext: profile.anchor_context,
      basketRatedG: profile.basket_rated_g,
      chirpPoint: profile.chirp_point,
      learned: profile.learned,
      source: profile.espresso_source,
    },
    rules,
  );
  const esp: EspressoCard = {
    ...espRecipe,
    grind_rpm: profile.espresso_rpm ?? null,
    feed_method: profile.feed_method ?? 'slow',
    ...nextMoves(espRecipe.time_window_s, rules),
  };
  const { rule_trace: filterTrace, target_total, ...filterRest } = filterRecipe(
    bean,
    { recipeId: profile.filter_recipe_id, anchor: profile.filter_anchor, prior: profile.filter_prior, again: profile.filter_again },
    rules,
  );
  // The schema types target_total as a string, so leave it out when unknown.
  const filter = target_total === null ? filterRest : { ...filterRest, target_total };

  const rec: Recommendation = {
    created_at: now.toISOString(),
    days_off_roast: input.days_off_roast ?? null,
    rest_warning: esp.rest_warning,
    espresso: esp,
    filter,
    confidence: input.roast_confidence,
    uncalibrated: esp.uncalibrated || filter.uncalibrated,
    rule_trace: [...toTrace('espresso', espressoTrace, rules), ...toTrace('filter', filterTrace, rules)],
  };
  if (input.id !== undefined) rec.bean_id = input.id;
  return rec;
}
