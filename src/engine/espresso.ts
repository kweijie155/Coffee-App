import { features } from './features';
import { pyRound, roundTo } from './round';
import { defaultRules, type Rules } from './rules';
import { tcaSetting } from './tca';
import type { AnchorContext, EspressoMode, EspressoRecipe, PreparedBean, TraceEntry } from './types';

export interface EspressoOptions {
  anchor?: number | null; // the user's calibrated dial setting; null means uncalibrated
  anchorContext?: AnchorContext | null; // the bag that anchor was dialed on
  mode?: EspressoMode;
  basketRatedG?: number | null; // stamped size or coin-test result; null if unknown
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
    { rule_id: 'minus_anchor_context', tag: esp.anchor_context.tag },
  ];
  let ratio = next.ratio;
  const temp = next.temp;

  if (mode === 'fast_flow') {
    grind = ff.grind_steps_from_anchor;
    ratio = (ff.ratio_range[0] + ff.ratio_range[1]) / 2;
    trace.push({ rule_id: 'fast_flow_mode', tag: ff.tag });
  } else {
    const cap = esp.grind_offset_cap_steps;
    grind = Math.max(-cap, Math.min(cap, grind));
  }

  // Dose to the basket, within its limits.
  const rated = opts.basketRatedG ?? esp.default_recipe.dose_g;
  const [lo, hi] = esp.dose_rules.limits_vs_rating_g;
  const dose = Math.max(rated + lo, Math.min(rated + hi, rated + next.dose));
  const yieldG = pyRound(dose * ratio);
  const tolerance = esp.yield_tolerance_g.value;

  // Time window: longer ratios need more time (07, "Time window from yield").
  let window: [number, number];
  if (mode === 'fast_flow') {
    window = [ff.time_s[0], ff.time_s[1]];
  } else {
    const tw = esp.time_window_model;
    const shift = (yieldG - tw.base_ratio * dose) / tw.late_flow_g_per_s;
    window = [
      pyRound(tw.base_window_s_at_ratio_2[0] + shift, 1),
      pyRound(Math.min(tw.upper_cap_s, tw.base_window_s_at_ratio_2[1] + shift), 1),
    ];
  }

  const tca = tcaSetting(temp, rules);
  const restMin = esp.min_rest_days[bean.roast_class];
  const days = bean.days_off_roast;
  const restWarning =
    days != null && days < restMin
      ? `${days} ${days === 1 ? 'day' : 'days'} off roast; minimum ${restMin} for this roast as espresso`
      : null;
  const dial = gear.grinder.dial;

  return {
    mode,
    dose_g: dose,
    dose_note: opts.basketRatedG ? null : 'basket rating unknown: run the coin test first',
    ratio: pyRound(ratio, 2),
    yield_g: yieldG,
    yield_range_g: [yieldG - tolerance, yieldG + tolerance],
    time_window_s: window,
    target_temp_c: pyRound(temp, 1),
    tca_preset: tca.preset,
    flush_level: tca.level,
    flush_s: tca.extra_s,
    flush_instruction: `flush until the stream runs steady, then ${tca.extra_s} s more, wait ${esp.tca_mapping.rebound_wait_s} s`,
    grind_setting: roundTo(anchor + dial.step_unit * grind, dial.recommended_resolution),
    grind_offset_steps: pyRound(grind, 2),
    effective_age_days: pyRound(bean.effective_age_days, 1),
    rest_warning: restWarning,
    uncalibrated,
    rule_trace: trace,
  };
}
