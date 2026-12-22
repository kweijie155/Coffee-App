import { prepareBean } from './bean';
import { espresso } from './espresso';
import { filterRecipe } from './filter';
import { defaultRules, type Rules } from './rules';
import type { AnchorContext, BeanInput, EspressoRecipe, FilterRecipe, TraceEntry } from './types';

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
  filter_anchor?: number | null;
  filter_recipe_id: string;
  basket_rated_g?: number | null;
}

// One rule behind the result, and which recipe it shaped.
export interface RecommendationTraceEntry {
  recipe: 'espresso' | 'filter';
  rule_id: string;
  tag: TraceTag;
  tag_detail: string; // the tag as the JSON has it
}

export interface Recommendation {
  bean_id?: string;
  created_at: string;
  days_off_roast: number | null;
  rest_warning: string | null;
  espresso: Omit<EspressoRecipe, 'rule_trace'>;
  filter: Omit<FilterRecipe, 'rule_trace' | 'target_total'> & { target_total?: string };
  // How sure the roast level is (the bag's roast_confidence, 0 to 1). It says
  // nothing about how good the recipe is.
  confidence: number;
  // True when either anchor is missing. A recipe card should read the flag on
  // its own recipe instead (espresso.uncalibrated or filter.uncalibrated).
  uncalibrated: boolean;
  rule_trace: RecommendationTraceEntry[]; // the rules behind both recipes
}

function toTrace(recipe: RecommendationTraceEntry['recipe'], trace: TraceEntry[]): RecommendationTraceEntry[] {
  return trace.map((t) => ({ recipe, rule_id: t.rule_id, tag: normaliseTag(t.tag), tag_detail: t.tag }));
}

// The recipe part of the Recommendation schema in data/schemas.json, for one
// bag. M3 adds the effect of each rule and the espresso pull settings (RPM, feed
// method, if_fast and if_slow).
export function recommend(
  input: BeanInput,
  profile: UserProfile,
  now: Date,
  rules: Rules = defaultRules,
): Recommendation {
  const bean = prepareBean(input, rules);
  const { rule_trace: espressoTrace, ...esp } = espresso(
    bean,
    {
      anchor: profile.espresso_anchor,
      anchorContext: profile.anchor_context,
      basketRatedG: profile.basket_rated_g,
    },
    rules,
  );
  const { rule_trace: filterTrace, target_total, ...filterRest } = filterRecipe(
    bean,
    { recipeId: profile.filter_recipe_id, anchor: profile.filter_anchor },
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
    rule_trace: [...toTrace('espresso', espressoTrace), ...toTrace('filter', filterTrace)],
  };
  if (input.id !== undefined) rec.bean_id = input.id;
  return rec;
}
