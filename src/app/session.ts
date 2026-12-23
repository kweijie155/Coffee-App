// Warm-up, idle time and sessions, worked out from the shot log and the
// Machine on taps (SPEC 4.2, 6.1).
import { MACHINE_ON_FORGET_HOURS } from '../config';
import { defaultRules, isSteamedMilk, type Rules } from '../engine';
import type { AppEvent, Shot } from '../storage/types';

export interface SessionState {
  machineOnAt: string | null;
  warmupMinutes: number | null;
  minutesSinceShot: number | null; // null on the first shot of a session
  lastWasMilkDrink: boolean;
  milkDrinksBefore: number;
  nextShotIndex: number;
}

type LoggedShot = Pick<Shot, 'timestamp' | 'drink_type'>;

export function sessionState(shots: LoggedShot[], events: AppEvent[], now: Date, rules: Rules = defaultRules): SessionState {
  const at = (iso: string) => Date.parse(iso);
  const minutes = (from: number, to: number) => (to - from) / 60_000;
  const t = now.getTime();
  const switches = events
    .filter((e) => (e.type === 'machine_on' || e.type === 'machine_off') && at(e.at) <= t)
    .sort((a, b) => at(a.at) - at(b.at));
  const last = switches.at(-1);
  const on = last?.type === 'machine_on' && minutes(at(last.at), t) < MACHINE_ON_FORGET_HOURS * 60 ? last : undefined;

  // Walk back through the shots until a long gap, or the machine being turned
  // on, starts the session.
  const past = shots.filter((s) => at(s.timestamp) <= t).sort((a, b) => at(b.timestamp) - at(a.timestamp));
  const gap = rules.esp.session_gap_min.value;
  const inSession: LoggedShot[] = [];
  let after = t;
  for (const shot of past) {
    const when = at(shot.timestamp);
    const switchedOnSince = switches.some((e) => e.type === 'machine_on' && at(e.at) > when && at(e.at) <= after);
    if (minutes(when, after) > gap || switchedOnSince) break;
    inSession.push(shot);
    after = when;
  }
  return {
    machineOnAt: on?.at ?? null,
    warmupMinutes: on ? Math.floor(minutes(at(on.at), t)) : null,
    minutesSinceShot: inSession.length ? minutes(at(inSession[0].timestamp), t) : null,
    lastWasMilkDrink: inSession.length > 0 && isSteamedMilk(inSession[0].drink_type, rules),
    milkDrinksBefore: inSession.filter((s) => isSteamedMilk(s.drink_type, rules)).length,
    nextShotIndex: inSession.length + 1,
  };
}

// How far the machine has warmed up, from 0 to 1. minutes: since it was switched on.
export function warmth(minutes: number | null, rules: Rules = defaultRules): number {
  return Math.min(1, (minutes ?? 0) / rules.esp.tca_mapping.warmup_warning_below_min);
}
