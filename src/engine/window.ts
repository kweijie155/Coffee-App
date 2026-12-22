import { pyRound } from './round';
import { defaultRules, type Rules } from './rules';

// The time window for a dose and yield: longer ratios need more time (07,
// "Time window from yield"). Recipes use the target yield; feedback uses the
// yield the shot actually had.
export function timeWindow(doseG: number, yieldG: number, rules: Rules = defaultRules): [number, number] {
  const tw = rules.esp.time_window_model;
  const shift = (yieldG - tw.base_ratio * doseG) / tw.late_flow_g_per_s;
  return [
    pyRound(tw.base_window_s_at_ratio_2[0] + shift, 1),
    pyRound(Math.min(tw.upper_cap_s, tw.base_window_s_at_ratio_2[1] + shift), 1),
  ];
}
