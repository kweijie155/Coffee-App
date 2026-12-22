import { defaultRules, type Rules } from './rules';
import type { FlushLevel } from './types';

export interface TcaSetting {
  preset: number;
  level: FlushLevel;
  extra_s: number;
}

// Pick the TCA preset nearest the target temperature, then the flush level
// that fine-tunes it (07, "Temperature: preset and flush level"). Preset 4 is
// never picked here because it isn't in auto_select_presets.
export function tcaSetting(targetC: number, rules: Rules = defaultRules): TcaSetting {
  const t = rules.esp.tca_mapping;
  let preset = t.auto_select_presets[0];
  let presetC = t.preset_temps_c_nominal[String(preset)];
  for (const p of t.auto_select_presets) {
    const c = t.preset_temps_c_nominal[String(p)];
    const d = Math.abs(c - targetC);
    const best = Math.abs(presetC - targetC);
    if (d < best || (d === best && p < preset)) {
      preset = p;
      presetC = c;
    }
  }

  // Each extra second of flushing cools the shot by deg_c_per_extra_s.
  const levels = Object.entries(t.flush_levels) as [FlushLevel, { extra_s: number }][];
  const extras = levels.map(([, v]) => v.extra_s);
  const standard = t.flush_levels.standard.extra_s;
  const wanted = standard - (targetC - presetC) / t.deg_c_per_extra_s;
  const extra = Math.max(Math.min(...extras), Math.min(Math.max(...extras), wanted));

  let [level, chosen] = levels[0];
  for (const [name, v] of levels) {
    if (Math.abs(v.extra_s - extra) < Math.abs(chosen.extra_s - extra)) {
      level = name;
      chosen = v;
    }
  }
  return { preset, level, extra_s: chosen.extra_s };
}
