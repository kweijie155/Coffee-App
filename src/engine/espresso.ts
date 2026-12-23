import { features, nudges } from './features';
import { ceilTo, pyRound, roundTo } from './round';
import { defaultRules, type Rules } from './rules';
import { flushInstruction, tcaSetting } from './tca';
import type { AnchorContext, EspressoMode, EspressoRecipe, EspressoSource, FeatureBean, Learned, PreparedBean, TraceEntry } from './types';
import { shiftWindow, timeWindow } from './window';

export interface EspressoOptions {
  anchor?: number | null; // the user's calibrated dial setting; null means uncalibrated
  anchorContext?: AnchorContext | null; // the bag that anchor was dialed on
  mode?: EspressoMode;
  basketRatedG?: number | null; // stamped size or coin-test result; null if unknown
  chirpPoint?: number | null; // dial setting where the burrs first touch, if known
  learned?: Learned; // what the user's shots taught; classic mode only
  source?: EspressoSource | null; // a recipe from elsewhere (convert.ts); classic mode only
}

const limitOffset = (steps: number, rules: Rules) => {
  const cap = rules.esp.grind_offset_cap_steps;
  return Math.max(-cap, Math.min(cap, steps));
};

// The grind steps already in an anchor: the bag's own, and those of the recipe it
// was dialed with.
const stepsIn = (context: AnchorContext, rules: Rules) => features(context, rules).grind + (context.recipe_grind_steps ?? 0);

// The dial setting the anchor predicts for a bag, before rounding and before
// anything learned from the bag itself. The learned offset is measured from it.
export function predictedSetting(bean: FeatureBean, anchor: { setting: number; context: AnchorContext } | null, rules: Rules = defaultRules): number {
  const defaults = rules.gear.grinder.default_anchors;
  const offset = features(bean, rules).grind - stepsIn(anchor?.context ?? defaults.espresso_anchor_context, rules);
  return (anchor?.setting ?? defaults.espresso_anchor) + rules.gear.grinder.dial.step_unit * limitOffset(offset, rules);
}

// The finest dial setting the app may suggest.
export function finestSetting(chirpPoint: number | null | undefined, rules: Rules = defaultRules): number {
  const { dial } = rules.gear.grinder;
  const finest = chirpPoint == null ? dial.min : Math.max(dial.min, chirpPoint + rules.esp.guardrails.chirp_margin);
  return ceilTo(finest, dial.recommended_resolution);
}

// The least and most coffee for a basket (guardrails, dose_limits_vs_basket_g).
export function doseLimits(ratedG: number, rules: Rules = defaultRules): [number, number] {
  const [low, high] = rules.esp.dose_rules.limits_vs_rating_g;
  return [ratedG + low, ratedG + high];
}

// The espresso recipe for one bag (07, step 2). Mirrors espresso() in
// reference_engine.py.
export function espresso(
  bean: PreparedBean,
  opts: EspressoOptions = {},
  rules: Rules = defaultRules,
): EspressoRecipe {
  const { esp, gear } = rules;
  const defaults = gear.grinder.default_anchors;
  const mode = opts.mode ?? 'classic';
  const ff = esp.fast_flow_mode;
  if (mode === 'fast_flow' && !ff.applies_to.includes(bean.roast_class)) {
    throw new Error(`Fast-flow mode applies only to ${ff.applies_to.join(' and ')} roasts`);
  }

  const uncalibrated = opts.anchor == null;
  const anchor = opts.anchor ?? defaults.espresso_anchor;
  // A context only means something with its own anchor, so a leftover one is
  // ignored when there is no calibrated anchor (07, "Anchor context").
  const context = (uncalibrated ? null : opts.anchorContext) ?? defaults.espresso_anchor_context;

  // Grind is an offset from the anchor, relative to the bag the anchor was dialed on.
  const next = features(bean, rules);
  const ref = stepsIn(context, rules);
  let grind = next.grind - ref;
  const trace: TraceEntry[] = [
    ...next.trace,
    { rule_id: 'minus_anchor_context', tag: esp.anchor_context.tag, effect: nudges({ grind_steps: -ref }) },
  ];
  let ratio = next.ratio;
  let temp = next.temp;
  const source = mode === 'classic' ? opts.source : null;
  const theirs = `sourced: ${source?.by}`;

  if (mode === 'fast_flow') {
    grind = ff.grind_steps_from_anchor;
    ratio = (ff.ratio_range[0] + ff.ratio_range[1]) / 2;
    trace.push({
      rule_id: 'fast_flow_mode',
      tag: ff.tag,
      effect: { set_grind_steps: grind, set_ratio: pyRound(ratio, 2) },
    });
  } else {
    const capped = limitOffset(grind, rules);
    if (capped !== grind) {
      trace.push({
        rule_id: 'grind_offset_cap',
        tag: esp.grind_offset_cap_tag,
        effect: nudges({ grind_steps: capped - grind }),
      });
    }
    grind = capped;
    // What K's shots taught comes on top of the rules above.
    const { grind_offset, ratio: preferred } = opts.learned ?? {};
    if (grind_offset) {
      grind += grind_offset.steps;
      trace.push({ rule_id: grind_offset.source, tag: `learned: ${grind_offset.from}`, effect: nudges({ grind_steps: grind_offset.steps }) });
    }
    if (preferred && source?.ratio == null) {
      const change = preferred.value - esp.roast_baselines[bean.roast_class].ratio;
      ratio += change;
      trace.push({ rule_id: 'preferred_ratio', tag: `learned: ${preferred.from}`, effect: nudges({ ratio: change }) });
    }
  }
  // A recipe from elsewhere replaces what the roast level would ask for.
  if (source) {
    grind += source.grind_steps;
    if (source.ratio !== null) {
      ratio = source.ratio;
      trace.push({ rule_id: 'recipe_ratio', tag: theirs, effect: { set_ratio: ratio } });
    }
    if (source.temp_c !== null) {
      temp = source.temp_c;
      trace.push({ rule_id: 'recipe_temp', tag: theirs, effect: { set_temp_c: temp } });
    }
  }

  // Dose to the basket, within its limits. Another recipe's dose counts when the
  // basket takes it.
  const rated = opts.basketRatedG ?? esp.default_recipe.dose_g;
  const [lowest, highest] = doseLimits(rated, rules);
  const fits = source?.dose_g != null && source.dose_g >= lowest && source.dose_g <= highest;
  const dose = fits ? source.dose_g! : pyRound(Math.max(lowest, Math.min(highest, rated + next.dose)), 1);
  trace.push({ rule_id: fits ? 'recipe_dose' : 'dose_rules', tag: fits ? theirs : esp.dose_rules.tag, effect: { set_dose_g: dose } });
  const yieldG = pyRound(dose * ratio);
  const tolerance = esp.yield_tolerance_g.value;
  const yieldRange: [number, number] = [yieldG - tolerance, yieldG + tolerance];
  trace.push({ rule_id: 'yield_tolerance', tag: esp.yield_tolerance_g.tag, effect: { yield_range_g: yieldRange } });

  let window: [number, number];
  if (mode === 'fast_flow') {
    window = [ff.time_s[0], ff.time_s[1]];
  } else {
    window = timeWindow(dose, yieldG, rules);
    trace.push({ rule_id: 'time_window_model', tag: esp.time_window_model.tag, effect: { time_window_s: window } });
    const { window_shift, sensitivity, aging } = opts.learned ?? {};
    if (window_shift) {
      window = shiftWindow(window, window_shift.seconds);
      trace.push({ rule_id: 'window_centre', tag: `learned: ${window_shift.from}`, effect: { time_window_s: window } });
    }
    if (source && source.window_shift_s !== 0) {
      if (!window_shift) window = shiftWindow(window, source.window_shift_s);
      trace.push({ rule_id: 'recipe_time', tag: rules.conv.espresso.tag, effect: { ...(window_shift ? {} : { time_window_s: window }), ...nudges({ grind_steps: source.grind_steps }) } });
    }
    // These two size the next change rather than this recipe.
    if (sensitivity) trace.push({ rule_id: 'sensitivity_model', tag: `learned: ${sensitivity.from}`, effect: { time_per_step: Math.exp(sensitivity.b) - 1 } });
    if (aging) trace.push({ rule_id: 'learned_aging', tag: `learned: ${aging.from}`, effect: { drift_per_10_days: pyRound(aging.steps_per_day * 10, 1) } });
  }

  const tca = tcaSetting(temp, rules);
  trace.push({
    rule_id: 'tca_mapping',
    tag: esp.tca_mapping.tag,
    effect: { tca_preset: tca.preset, flush_level: tca.level },
  });
  const restMin = esp.min_rest_days[bean.roast_class];
  // Days in the freezer don't count as rest.
  const days = bean.days_room ?? bean.days_off_roast;
  const wasFrozen = days != null && bean.days_off_roast != null && days < bean.days_off_roast;
  const restWarning =
    days != null && days < restMin
      ? `${days} ${days === 1 ? 'day' : 'days'} ${wasFrozen ? 'of rest, not counting the freezer' : 'off roast'}; minimum ${restMin} for this roast as espresso`
      : null;
  if (restWarning) {
    trace.push({ rule_id: 'min_rest_days', tag: esp.min_rest_days.tag, effect: { min_rest_days: restMin } });
  }

  const dial = gear.grinder.dial;
  let setting = roundTo(anchor + dial.step_unit * grind, dial.recommended_resolution);
  const finest = finestSetting(opts.chirpPoint, rules);
  if (setting < finest) {
    setting = finest;
    trace.push({ rule_id: 'finest_setting', tag: esp.guardrails.tag, effect: { set_grind_setting: setting } });
  }
  setting = Math.min(setting, dial.max);

  return {
    mode,
    dose_g: dose,
    dose_note: opts.basketRatedG ? null : 'basket rating unknown: run the coin test first',
    ratio: pyRound(ratio, 2),
    yield_g: yieldG,
    yield_range_g: yieldRange,
    time_window_s: window,
    target_temp_c: pyRound(temp, 1),
    tca_preset: tca.preset,
    flush_level: tca.level,
    flush_s: tca.extra_s,
    flush_instruction: flushInstruction(tca.extra_s, rules),
    grind_setting: setting,
    grind_offset_steps: pyRound(grind, 2),
    anchor_setting: anchor,
    effective_age_days: pyRound(bean.effective_age_days, 1),
    rest_warning: restWarning,
    uncalibrated,
    rule_trace: trace,
  };
}
