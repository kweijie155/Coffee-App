import { roundTo } from './round';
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
  const anchor = opts.anchor ?? gear.grinder.default_anchors.filter_anchor;
  const roast = bean.roast_class;
  const proc = bean.process ?? 'washed';
  // Dose, water and target time come straight from the recipe, so its tag leads.
  const trace: TraceEntry[] = [{ rule_id: `filter_recipe_${recipe.id}`, tag: recipe.tag }];

  // Water temperature by roast, then process and decaf nudges, then limits.
  const mods = fil.water_temp_modifiers_c;
  let temp = fil.water_temp_by_roast_c[roast];
  trace.push({ rule_id: `filter_temp_${roast}`, tag: fil.water_temp_by_roast_c.tag });
  const procTemp = (mods as unknown as Record<string, unknown>)[proc];
  if (typeof procTemp === 'number' && procTemp !== 0) {
    temp += procTemp;
    trace.push({ rule_id: `filter_temp_${proc}`, tag: mods.tag });
  }
  if (bean.decaf) {
    temp += mods.decaf;
    trace.push({ rule_id: 'filter_temp_decaf', tag: mods.tag });
  }
  temp = Math.max(mods.floor, Math.min(mods.ceiling, temp));

  // Grind steps from the filter anchor: roast, process, altitude, brewer.
  const go = fil.grind_offsets_steps;
  let steps = go.roast[roast];
  trace.push({ rule_id: `filter_grind_${roast}`, tag: go.tag });
  const procSteps = go.process[proc] ?? 0;
  if (procSteps !== 0) {
    steps += procSteps;
    trace.push({ rule_id: `filter_grind_${proc}`, tag: go.tag });
  }
  if (bean.altitude_band) {
    steps += go.altitude_band[bean.altitude_band];
    trace.push({ rule_id: `filter_grind_altitude_${bean.altitude_band}`, tag: go.tag });
  }
  const brewerOffsets = gear.grinder.brewer_offsets_steps_from_filter_anchor;
  const brewer = RECIPE_TO_BREWER[opts.recipeId];
  const brewerSteps = brewer === undefined ? undefined : brewerOffsets[brewer];
  if (typeof brewerSteps === 'number' && brewerSteps !== 0) {
    steps += brewerSteps;
    trace.push({ rule_id: `filter_brewer_${brewer}`, tag: String(brewerOffsets.tag) });
  }
  trace.push({ rule_id: 'filter_rpm', tag: fil.rpm.tag });
  const dial = gear.grinder.dial;

  return {
    recipe_id: opts.recipeId,
    dose_g: recipe.dose_g ?? null,
    water_g: recipe.water_g ?? recipe.hot_water_g ?? null,
    ice_g: recipe.ice_g ?? null,
    water_temp_c: temp,
    grind_setting: roundTo(anchor + dial.step_unit * steps, dial.recommended_resolution),
    grind_rpm: fil.rpm.default,
    target_total: recipe.target_total ?? null,
    uncalibrated,
    rule_trace: trace,
  };
}
