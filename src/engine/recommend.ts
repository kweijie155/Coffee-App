import { prepareBean } from './bean';
import { espresso } from './espresso';
import { filterRecipe } from './filter';
import { defaultRules, type Rules } from './rules';
import type { AnchorContext, BeanInput, EspressoRecipe, FilterRecipe } from './types';

// The five tags the Recommendation schema allows (data/schemas.json).
export const TRACE_TAGS = ['sourced', 'consensus', 'heuristic', 'sourced_direction', 'learned'] as const;
export type TraceTag = (typeof TRACE_TAGS)[number];

// The JSON uses richer tags such as "consensus_direction", "sourced_ratio" or
// "sourced_concept_heuristic_values (...)". Anything that mentions heuristic
// counts as heuristic, so the app never claims more certainty than the JSON
// does. The original tag is kept as tag_detail.
export function normaliseTag(raw: string): TraceTag {
  if ((TRACE_TAGS as readonly string[]).includes(raw)) return raw as TraceTag;
  if (raw.includes('heuristic')) return 'heuristic';
  if (raw.startsWith('sourced_direction')) return 'sourced_direction';
  if (raw.startsWith('sourced')) return 'sourced';
  if (raw.startsWith('consensus')) return 'consensus';
  return 'heuristic';
}

export interface UserProfile {
  espresso_anchor?: number | null;
  anchor_context?: AnchorContext | null;
  filter_anchor?: number | null;
  filter_recipe_id: string;
  basket_rated_g?: number | null;
}

export interface Recommendation {
  bean_id?: string;
  created_at: string;
  days_off_roast: number | null;
  rest_warning: string | null;
  espresso: EspressoRecipe;
  filter: Omit<FilterRecipe, 'target_total'> & { target_total?: string };
  confidence: number;
  uncalibrated: boolean;
  rule_trace: { rule_id: string; tag: TraceTag; tag_detail: string }[];
}

// Everything the recipe screens need for one bag, shaped like the
// Recommendation schema in data/schemas.json.
export function recommend(
  input: BeanInput,
  profile: UserProfile,
  now: Date,
  rules: Rules = defaultRules,
): Recommendation {
  const bean = prepareBean(input, rules);
  const esp = espresso(
    bean,
    {
      anchor: profile.espresso_anchor,
      anchorContext: profile.anchor_context,
      basketRatedG: profile.basket_rated_g,
    },
    rules,
  );
  const { target_total, ...filterRest } = filterRecipe(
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
    rule_trace: [...esp.rule_trace, ...filter.rule_trace].map((t) => ({
      rule_id: t.rule_id,
      tag: normaliseTag(t.tag),
      tag_detail: t.tag,
    })),
  };
  if (input.id !== undefined) rec.bean_id = input.id;
  return rec;
}
