import { pyRound } from './round';
import { defaultRules, type Rules } from './rules';

// The time window for a dose and yield: longer ratios need more time (07,
// "Time window from yield"). Recipes use the target yield; feedback uses the
// yield the shot actually had.
export function timeWindow(doseG: number, yieldG: number, rules: Rules = defaultRules): [number, number] {
  const tw = rules.esp.time_window_model;
  const shift = (yieldG - tw.base_ratio * doseG) / tw.late_flow_g_per_s;
  const upper = Math.min(tw.upper_cap_s, tw.base_window_s_at_ratio_2[1] + shift);
  // Past the cap, only the lower end would keep moving and the two would cross.
  const lower = Math.min(tw.base_window_s_at_ratio_2[0] + shift, upper - tw.min_width_s);
  return [pyRound(lower, 1), pyRound(upper, 1)];
}

// The window moved by what a bag's balanced shots taught (learning.window_centre).
export const shiftWindow = ([low, high]: [number, number], seconds: number): [number, number] => [pyRound(low + seconds, 1), pyRound(high + seconds, 1)];

// Seconds as "2:45".
export const mmss = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
