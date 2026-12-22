import { features, nudges } from './features';
import { ceilTo, pyRound, roundTo } from './round';
import { defaultRules, type Rules } from './rules';
import { flushInstruction, tcaSetting } from './tca';
import type { AnchorContext, EspressoMode, EspressoRecipe, PreparedBean, TraceEntry } from './types';
import { timeWindow } from './window';

export interface EspressoOptions {
  anchor?: number | null; // the user's calibrated dial setting; null means uncalibrated
  anchorContext?: AnchorContext | null; // the bag that anchor was dialed on
  mode?: EspressoMode;
  basketRatedG?: number | null; // stamped size or coin-test result; null if unknown
  chirpPoint?: number | null; // dial setting where the burrs first touch, if known
}

// The finest dial setting the app may suggest.
export function finestSetting(chirpPoint: number | null | undefined, rules: Rules = defaultRules): number {
  const { dial } = rules.gear.grinder;
  const finest = chirpPoint == null ? dial.min : Math.max(dial.min, chirpPoint + rules.esp.guardrails.chirp_margin);
  return ceilTo(finest, dial.recommended_resolution);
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
  const ref = features(context, rules);
  let grind = next.grind - ref.grind;
  const trace: TraceEntry[] = [
    ...next.trace,
    { rule_id: 'minus_anchor_context', tag: esp.anchor_context.tag, effect: nudges({ grind_steps: -ref.grind }) },
  ];
  let ratio = next.ratio;
  const temp = next.temp;

  if (mode === 'fast_flow') {
    grind = ff.grind_steps_from_anchor;
    ratio = (ff.ratio_range[0] + ff.ratio_range[1]) / 2;
    trace.push({
      rule_id: 'fast_flow_mode',
      tag: ff.tag,
      effect: { set_grind_steps: grind, set_ratio: pyRound(ratio, 2) },
    });
  } else {
    const cap = esp.grind_offset_cap_steps;
    const capped = Math.max(-cap, Math.min(cap, grind));
    if (capped !== grind) {
      trace.push({
        rule_id: 'grind_offset_cap',
        tag: esp.grind_offset_cap_tag,
        effect: nudges({ grind_steps: capped - grind }),
      });
    }
    grind = capped;
  }

  // Dose to the basket, within its limits.
  const rated = opts.basketRatedG ?? esp.default_recipe.dose_g;
  const [lo, hi] = esp.dose_rules.limits_vs_rating_g;
  const dose = pyRound(Math.max(rated + lo, Math.min(rated + hi, rated + next.dose)), 1);
  trace.push({ rule_id: 'dose_rules', tag: esp.dose_rules.tag, effect: { set_dose_g: dose } });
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
  }

  const tca = tcaSetting(temp, rules);
  trace.push({
    rule_id: 'tca_mapping',
    tag: esp.tca_mapping.tag,
    effect: { tca_preset: tca.preset, flush_level: tca.level },
  });
  const restMin = esp.min_rest_days[bean.roast_class];
  const days = bean.days_off_roast;
  const restWarning =
    days != null && days < restMin
      ? `${days} ${days === 1 ? 'day' : 'days'} off roast; minimum ${restMin} for this roast as espresso`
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
