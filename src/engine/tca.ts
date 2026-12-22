import { defaultRules, type Rules } from './rules';
import type { FlushLevel, RoastClass } from './types';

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

// "flush until the stream runs steady, then 3 s more, then wait 30 s". The hot
// level adds nothing, so it says so instead of "then 0 s more".
export function flushInstruction(extraS: number, rules: Rules = defaultRules): string {
  const extra = extraS ? `then ${extraS} s more` : 'nothing extra';
  return `flush until the stream runs steady, ${extra}, then wait ${rules.esp.tca_mapping.rebound_wait_s} s`;
}

export interface TcaState {
  preset: number;
  level: FlushLevel;
}

// The machine's brewing states in order, coolest first: 1-cool ... 3-hot, 4-cool.
export function tcaStates(rules: Rules = defaultRules): TcaState[] {
  return rules.esp.tca_mapping.temperature_step_order.map((s) => {
    const [preset, level] = s.split('-');
    return { preset: Number(preset), level: level as FlushLevel };
  });
}

// One state hotter (+1) or cooler (-1), or null when there is nowhere to go.
// Preset 4 is only for a very light roast on a well warmed machine (06).
export function stepTemperature(
  from: TcaState,
  direction: 1 | -1,
  bean: { roast_class: RoastClass; warmup_minutes?: number | null },
  rules: Rules = defaultRules,
): TcaState | null {
  const t = rules.esp.tca_mapping;
  const states = tcaStates(rules);
  const at = states.findIndex((s) => s.preset === from.preset && s.level === from.level);
  const next = states[at + direction];
  if (at < 0 || !next) return null;
  if (direction === 1 && !t.auto_select_presets.includes(next.preset)) {
    const p4 = t.preset_4_rule;
    const allowed =
      p4.roast_class_any.includes(bean.roast_class) &&
      `${from.preset}-${from.level}` === p4.from_state &&
      `${next.preset}-${next.level}` === p4.to_state &&
      (bean.warmup_minutes ?? 0) >= p4.warmup_minutes_ge;
    if (!allowed) return null;
  }
  return next;
}

// A state the app may recommend: the state itself, or the hottest ordinary one
// when it is preset 4 without the conditions for it.
export function allowedState(
  state: TcaState,
  bean: { roast_class: RoastClass; warmup_minutes?: number | null },
  rules: Rules = defaultRules,
): TcaState {
  const t = rules.esp.tca_mapping;
  const p4 = t.preset_4_rule;
  if (t.auto_select_presets.includes(state.preset)) return state;
  const ok =
    p4.roast_class_any.includes(bean.roast_class) &&
    `${state.preset}-${state.level}` === p4.to_state &&
    (bean.warmup_minutes ?? 0) >= p4.warmup_minutes_ge;
  return ok ? state : tcaStates(rules).find((s) => `${s.preset}-${s.level}` === p4.from_state)!;
}

export interface FlushPlan {
  kind: 'full' | 'short';
  title: string;
  instruction: string;
  why: string;
}

// How long to flush depends on how long the water in the heat exchanger has
// been overheating (06, "Temperature routine"). A milk drink counts as idle.
// Between the two windows the full flush still works, because it ends when the
// stream settles rather than after a fixed time.
export function flushPlan(
  level: FlushLevel,
  idle: { minutesSinceShot: number | null; lastWasMilkDrink: boolean },
  rules: Rules = defaultRules,
): FlushPlan {
  const t = rules.esp.tca_mapping;
  const extraS = t.flush_levels[level].extra_s;
  const { minutesSinceShot: mins, lastWasMilkDrink } = idle;
  if (mins !== null && mins <= t.recent_shot_window_min && !lastWasMilkDrink) {
    const extra = extraS ? `, then ${extraS} s more` : '';
    return {
      kind: 'short',
      title: 'Short flush',
      instruction: `Flush for ${t.recent_shot_flush}${extra}, then wait ${t.rebound_wait_s} s.`,
      why: `You pulled a shot ${mins < 1 ? 'less than a minute' : `${Math.floor(mins)} min`} ago, so the water has had little time to overheat.`,
    };
  }
  let why = `The machine has been idle for ${t.idle_threshold_min} min or more.`;
  if (mins === null) why = 'First shot of the session: the water overheats while the machine idles.';
  else if (lastWasMilkDrink) why = 'You steamed milk after the last shot, which heats the water like idling does.';
  else if (mins < t.idle_threshold_min) why = `Last shot was ${Math.floor(mins)} min ago. The stream may settle sooner than usual.`;
  const text = flushInstruction(extraS, rules);
  return { kind: 'full', title: 'Full flush', instruction: `${text[0].toUpperCase()}${text.slice(1)}.`, why };
}
