import type { BrewPlan } from './brewFeedback';
import { nudges } from './features';
import { pyRound, roundTo } from './round';
import { defaultRules, type Rules } from './rules';
import type { FilterRecipe, PreparedBean, TraceEntry } from './types';

// Which brewer offset in gear.json each recipe uses. Mirrors RECIPE_TO_BREWER
// in reference_engine.py.
const RECIPE_TO_BREWER: Record<string, string> = {
  hoffmann_1cup_v60: 'v60_1cup',
  hoffmann_ultimate_v60: 'v60_ultimate_30g',
  kasuya_4_6: 'kasuya_4_6',
  hoffmann_switch: 'hario_switch',
  kasuya_switch_hybrid: 'hario_switch',
  iced_v60_app_default: 'iced_v60',
};

export interface FilterOptions {
  recipeId: string; // an id from filter_rules.json recipes
  anchor?: number | null; // calibrated filter anchor; null means uncalibrated
  prior?: number | null; // another paper's anchor, to start from while there is none
  again?: OwnRecipe | null; // K's own recipe for this coffee, which replaces the rules
}

export interface OwnRecipe {
  plan: BrewPlan;
  from: string; // which brew, for "How this was worked out"
}

// Grind steps from the filter anchor for one bag: roast, process, altitude and
// brewer.
type Offsets = Pick<PreparedBean, 'roast_class' | 'process' | 'altitude_band'>;

function grindOffset(bean: Offsets, recipeId: string, { fil, gear }: Rules): { steps: number; trace: TraceEntry[] } {
  const go = fil.grind_offsets_steps;
  const proc = bean.process ?? 'washed';
  let steps = go.roast[bean.roast_class];
  const trace: TraceEntry[] = [{ rule_id: `filter_grind_${bean.roast_class}`, tag: go.tag, effect: nudges({ grind_steps: steps }) }];
  const procSteps = go.process[proc] ?? 0;
  if (procSteps !== 0) {
    steps += procSteps;
    trace.push({ rule_id: `filter_grind_${proc}`, tag: go.tag, effect: nudges({ grind_steps: procSteps }) });
  }
  if (bean.altitude_band) {
    const altitudeSteps = go.altitude_band[bean.altitude_band];
    steps += altitudeSteps;
    trace.push({ rule_id: `filter_grind_altitude_${bean.altitude_band}`, tag: go.tag, effect: nudges({ grind_steps: altitudeSteps }) });
  }
  const brewerOffsets = gear.grinder.brewer_offsets_steps_from_filter_anchor;
  const brewer = RECIPE_TO_BREWER[recipeId];
  const brewerSteps = brewer === undefined ? undefined : brewerOffsets[brewer];
  if (typeof brewerSteps === 'number' && brewerSteps !== 0) {
    steps += brewerSteps;
    trace.push({ rule_id: `filter_brewer_${brewer}`, tag: String(brewerOffsets.tag), effect: nudges({ grind_steps: brewerSteps }) });
  }
  return { steps, trace };
}

// How many steps one coffee's grind is from the anchor's.
export const filterGrindSteps = (bean: Offsets, recipeId: string, rules: Rules = defaultRules): number => grindOffset(bean, recipeId, rules).steps;

// The filter anchor a dialed setting points at: the same setting with this bag's
// offsets taken out, so the next coffee can add its own (SPEC 6.5).
export function normaliseFilterAnchor(setting: number, bean: Offsets, recipeId: string, rules: Rules = defaultRules): number {
  return pyRound(setting - rules.gear.grinder.dial.step_unit * grindOffset(bean, recipeId, rules).steps, 2);
}

// The filter recipe for one bag (07, step 3). Mirrors filter_recipe() in
// reference_engine.py, plus a rule trace.
export function filterRecipe(
  bean: PreparedBean,
  opts: FilterOptions,
  rules: Rules = defaultRules,
): FilterRecipe {
  const { fil, gear } = rules;
  const recipe = fil.recipes.find((r) => r.id === opts.recipeId);
  if (!recipe) throw new Error(`Unknown filter recipe: ${opts.recipeId}`);
  const uncalibrated = opts.anchor == null;
  const anchor = opts.anchor ?? opts.prior ?? gear.grinder.default_anchors.filter_anchor;
  const roast = bean.roast_class;
  const proc = bean.process ?? 'washed';
  // Dose, water and target time come straight from the recipe, so its tag leads.
  const waterG = recipe.water_g ?? recipe.hot_water_g;
  const trace: TraceEntry[] = [
    {
      rule_id: `filter_recipe_${recipe.id}`,
      tag: recipe.tag,
      effect: {
        ...(recipe.dose_g === undefined ? {} : { set_dose_g: recipe.dose_g }),
        ...(waterG === undefined ? {} : { water_g: waterG }),
      },
    },
  ];

  const rpm: TraceEntry = { rule_id: 'filter_rpm', tag: fil.rpm.tag, effect: { rpm: fil.rpm.default } };
  const same = { recipe_id: opts.recipeId, ice_g: recipe.ice_g ?? null, grind_rpm: fil.rpm.default, anchor_setting: anchor, target_total: recipe.target_total ?? null, uncalibrated };

  if (opts.again) {
    const { plan, from } = opts.again;
    const effect = { set_dose_g: plan.dose_g, water_g: plan.water_g, set_temp_c: plan.water_temp_c, grind_setting: plan.grind_setting };
    return { ...same, ...plan, rule_trace: [...trace, { rule_id: 'filter_same_coffee', tag: `learned: ${from}`, effect }, rpm] };
  }

  // Water temperature by roast, then process and decaf nudges, then limits.
  const mods = fil.water_temp_modifiers_c;
  let temp = fil.water_temp_by_roast_c[roast];
  trace.push({ rule_id: `filter_temp_${roast}`, tag: fil.water_temp_by_roast_c.tag, effect: { set_temp_c: temp } });
  const procTemp = (mods as unknown as Record<string, unknown>)[proc];
  if (typeof procTemp === 'number' && procTemp !== 0) {
    temp += procTemp;
    trace.push({ rule_id: `filter_temp_${proc}`, tag: mods.tag, effect: nudges({ temp_c: procTemp }) });
  }
  if (bean.decaf) {
    temp += mods.decaf;
    trace.push({ rule_id: 'filter_temp_decaf', tag: mods.tag, effect: nudges({ temp_c: mods.decaf }) });
  }
  const limited = Math.max(mods.floor, Math.min(mods.ceiling, temp));
  if (limited !== temp) {
    trace.push({ rule_id: 'filter_temp_limits', tag: mods.tag, effect: { set_temp_c: limited } });
  }
  temp = limited;

  if (uncalibrated && opts.prior != null) trace.push({ rule_id: 'filter_other_paper', tag: fil.learning.other_paper.tag, effect: { anchor_setting: anchor } });
  const { steps, trace: grindTrace } = grindOffset(bean, opts.recipeId, rules);
  trace.push(...grindTrace, rpm);
  const dial = gear.grinder.dial;

  return {
    ...same,
    dose_g: recipe.dose_g ?? null,
    water_g: waterG ?? null,
    water_temp_c: temp,
    grind_setting: Math.min(dial.max, Math.max(dial.min, roundTo(anchor + dial.step_unit * steps, dial.recommended_resolution))),
    rule_trace: trace,
  };
}
