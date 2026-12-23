import { pyRound } from './round';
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

const stateName = (s: TcaState) => `${s.preset}-${s.level}`;
function stateNamed(name: string): TcaState {
  const [preset, level] = name.split('-');
  return { preset: Number(preset), level: level as FlushLevel };
}

// Roughly how hot a state brews, by the numbers in the JSON. Only for comparing
// states: the machine shows no degrees, so the app doesn't either (06).
export function stateDegrees({ preset, level }: TcaState, rules: Rules = defaultRules): number {
  const t = rules.esp.tca_mapping;
  const extra = t.flush_levels[level].extra_s - t.flush_levels.standard.extra_s;
  return pyRound(t.preset_temps_c_nominal[String(preset)] - extra * t.deg_c_per_extra_s, 2);
}

// Is preset 4 all right here? Only for a very light roast on a well warmed
// machine (06).
function preset4Allowed(bean: { roast_class: RoastClass; warmup_minutes?: number | null }, rules: Rules): boolean {
  const p4 = rules.esp.tca_mapping.preset_4_rule;
  return p4.roast_class_any.includes(bean.roast_class) && (bean.warmup_minutes ?? 0) >= p4.warmup_minutes_ge;
}

// One state hotter (+1) or cooler (-1), or null when there is nowhere to go:
// another flush first, because the preset can only be changed while switching
// the machine on. When the flush runs out, the preset next to this one, at the
// level that is closest to one flush level away (tca_mapping.temperature_step).
export function stepTemperature(
  from: TcaState,
  direction: 1 | -1,
  bean: { roast_class: RoastClass; warmup_minutes?: number | null },
  rules: Rules = defaultRules,
): TcaState | null {
  const t = rules.esp.tca_mapping;
  const p4 = t.preset_4_rule;
  // Preset 4 has one way in and the same way out.
  if (stateName(from) === p4.to_state) return direction === -1 ? stateNamed(p4.from_state) : null;
  if (stateName(from) === p4.from_state && direction === 1) return preset4Allowed(bean, rules) ? stateNamed(p4.to_state) : null;

  const levels = Object.keys(t.flush_levels) as FlushLevel[];
  const oneLevel = (t.flush_levels.standard.extra_s - t.flush_levels.hot.extra_s) * t.deg_c_per_extra_s;
  const warmer = (to: TcaState) => (stateDegrees(to, rules) - stateDegrees(from, rules)) * direction;
  for (const preset of [from.preset, from.preset + direction]) {
    if (!t.auto_select_presets.includes(preset)) continue;
    const [nearest] = levels
      .map((level) => ({ preset, level }))
      .filter((to) => warmer(to) > 0)
      .sort((a, b) => Math.abs(warmer(a) - oneLevel) - Math.abs(warmer(b) - oneLevel));
    if (nearest) return nearest;
  }
  return null;
}

// A state the app may recommend: the state itself, or the hottest ordinary one
// when it is preset 4 without the conditions for it.
export function allowedState(
  state: TcaState,
  bean: { roast_class: RoastClass; warmup_minutes?: number | null },
  rules: Rules = defaultRules,
): TcaState {
  const t = rules.esp.tca_mapping;
  if (t.auto_select_presets.includes(state.preset)) return state;
  return stateName(state) === t.preset_4_rule.to_state && preset4Allowed(bean, rules) ? state : stateNamed(t.preset_4_rule.from_state);
}

export interface FlushPlan {
  kind: 'full' | 'short';
  title: string;
  instruction: string; // what the title means. The seconds stand beside the title (flushBrief in words.ts).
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
  const extra = extraS ? '' : ', and nothing extra';
  const { minutesSinceShot: mins, lastWasMilkDrink } = idle;
  if (mins !== null && mins <= t.recent_shot_window_min && !lastWasMilkDrink) {
    return {
      kind: 'short',
      title: 'Short flush',
      instruction: `Flush for ${t.recent_shot_flush}${extra}.`,
      why: `You pulled a shot ${mins < 1 ? 'less than a minute' : `${Math.floor(mins)} min`} ago, so the water has had little time to overheat.`,
    };
  }
  let why = `The machine has been idle for ${t.idle_threshold_min} min or more.`;
  if (mins === null) why = 'First shot of the session: the water overheats while the machine idles.';
  else if (lastWasMilkDrink) why = 'You steamed milk after the last shot, which heats the water like idling does.';
  else if (mins < t.idle_threshold_min) why = `Last shot was ${Math.floor(mins)} min ago. The stream may settle sooner than usual.`;
  return { kind: 'full', title: 'Full flush', instruction: `Flush until the stream runs steady${extra}.`, why };
}
