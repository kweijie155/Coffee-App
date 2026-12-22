import { agingGrindDrift } from './bean';
import { pyRound } from './round';
import { defaultRules, type ModifierWhen, type Rules } from './rules';
import type { FeatureBean, Features, RuleEffect } from './types';

type Nudge = 'grind_steps' | 'temp_c' | 'ratio' | 'dose_g';

// The effect part of a trace entry: what a rule added, leaving out zeros.
export function nudges(values: Partial<Record<Nudge, number>>): RuleEffect {
  const out: RuleEffect = {};
  for (const [key, value] of Object.entries(values) as [Nudge, number][]) {
    const rounded = pyRound(value, 2);
    if (rounded !== 0) out[key] = rounded;
  }
  return out;
}

// The conditions modifierApplies() can check. An unknown one must stop the
// engine: ignoring it would apply the rule to bags it wasn't written for.
const KNOWN_CONDITIONS = ['process', 'altitude_band', 'decaf', 'frozen', 'species_includes'];

export function modifierApplies(when: ModifierWhen, bean: FeatureBean): boolean {
  for (const key of Object.keys(when)) {
    if (!KNOWN_CONDITIONS.includes(key)) {
      throw new Error(`Unknown rule condition "${key}" in espresso_rules.json: the engine needs to support it first`);
    }
  }
  if (when.process !== undefined && bean.process !== when.process) return false;
  if (when.altitude_band !== undefined && bean.altitude_band !== when.altitude_band) return false;
  if (when.decaf !== undefined && Boolean(bean.decaf) !== when.decaf) return false;
  if (when.frozen !== undefined && Boolean(bean.frozen) !== when.frozen) return false;
  if (when.species_includes !== undefined) {
    const wanted = when.species_includes;
    if (!(bean.species ?? []).some((s) => wanted.includes(s))) return false;
  }
  return true;
}

// Roast baseline plus every modifier that applies (07, "Bean features").
// Grind is in steps (0.1 on the dial), before subtracting the anchor context.
export function features(bean: FeatureBean, rules: Rules = defaultRules): Features {
  const { esp } = rules;
  const base = esp.roast_baselines[bean.roast_class];
  const out: Features = {
    grind: base.grind_steps,
    temp: base.temp_c,
    ratio: base.ratio,
    dose: 0,
    trace: [
      {
        rule_id: `baseline_${bean.roast_class}`,
        tag: base.tag,
        effect: { ...nudges({ grind_steps: base.grind_steps }), set_temp_c: base.temp_c, set_ratio: base.ratio },
      },
    ],
  };
  let damped = false;

  // Overlap damping: a roaster who printed the roast level already roasted
  // dense coffees lighter, so altitude and process nudges are halved.
  const altRule = esp.overlap_rules.altitude_grind_multiplier_if_roast_from_label_conf_ge;
  const processMultiplier = esp.overlap_rules.process_temp_and_ratio_multiplier;
  const damp = bean.roast_confidence >= altRule.threshold;

  for (const m of esp.modifiers) {
    if (!modifierApplies(m.when, bean)) continue;
    let grind = m.grind_steps;
    let temp = m.temp_c;
    let ratio = m.ratio;
    const isAltitude = m.when.altitude_band !== undefined;
    const isProcess = m.when.process !== undefined;
    if (damp && isAltitude) {
      grind *= altRule.multiplier;
      temp *= altRule.multiplier;
    }
    if (damp && isProcess && !isAltitude) {
      temp *= processMultiplier;
      ratio *= processMultiplier;
    }
    if (grind !== m.grind_steps || temp !== m.temp_c || ratio !== m.ratio) damped = true;
    out.grind += grind;
    out.temp += temp;
    out.ratio += ratio;
    out.dose += m.dose_g;
    out.trace.push({
      rule_id: m.id,
      tag: m.tag,
      effect: nudges({ grind_steps: grind, temp_c: temp, ratio, dose_g: m.dose_g }),
    });
  }
  // The nudges above are already the halved ones; this entry says why.
  if (damped) out.trace.push({ rule_id: 'overlap_damping', tag: esp.overlap_rules.tag, effect: {} });

  const aging = esp.aging_model;
  const drift = agingGrindDrift(bean.effective_age_days, rules);
  const doseDrift = bean.effective_age_days > aging.dose_drift_after_day ? aging.dose_drift_g : 0;
  out.grind += drift;
  out.dose += doseDrift;
  if (drift !== 0 || doseDrift !== 0) {
    out.trace.push({
      rule_id: 'aging_model',
      tag: aging.tag,
      effect: nudges({ grind_steps: drift, dose_g: doseDrift }),
    });
  }
  return out;
}
