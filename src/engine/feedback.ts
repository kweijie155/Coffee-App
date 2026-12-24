// What to change after a shot (07, step 4). The ordered rules in
// espresso_rules.json decide; this file only reads their conditions and
// actions. It throws on a condition or action it doesn't know, as features()
// does, so a new rule can't be silently ignored.
//
// Nothing here is stored. The app replays a bag's shots from the first one, so
// editing or deleting a shot in History corrects every later suggestion.
import { finestSetting } from './espresso';
import { fitSensitivity, logFlow, onlyGrindChanged, repeatGap, stepsToTarget, tasteWeight, timeFromLeverUp } from './learn';
import { pyRound, roundTo } from './round';
import { defaultRules, type FeedbackRule, type Rules } from './rules';
import { allowedState, stateDegrees, stepTemperature, type TcaState } from './tca';
import type { FlushLevel, RoastClass } from './types';
import { shiftWindow, timeWindow } from './window';

export type TasteFlag = 'sour_and_bitter' | 'drying' | 'vegetal' | 'harsh' | 'salty' | 'stale';

export interface Taste {
  extraction: number; // -2 very sour, 0 balanced, +2 very bitter
  strength: number; // -2 weak, +2 intense
  flags?: TasteFlag[];
  tasted_in?: 'straight' | 'milk' | 'iced';
  calibrated_user?: boolean; // K had told sour from bitter in the reference cups
}

// The settings a shot aims for.
export interface ShotPlan {
  dose_g: number;
  yield_g: number;
  grind_setting: number;
  tca_preset: number;
  flush_level: FlushLevel;
}

export interface FeedbackShot {
  dose_g: number;
  yield_g: number;
  time_s: number;
  first_drip_s?: number | null;
  grind_setting: number;
  tca_preset: number;
  flush_level: FlushLevel;
  taste: Taste | null; // null when the shot choked and there was nothing to taste
  timer_source?: 'app' | 'lever_up' | 'first_drip'; // what started the clock
  channeling_seen?: boolean;
  spurts?: boolean | null;
  uneven_side?: boolean | null;
  warmup_minutes?: number | null;
  drink_type?: string;
  plan: ShotPlan; // what the app had asked for
  grind_rpm?: number | null;
  frozen?: boolean;
  timestamp?: string;
  weight?: { time: number; taste: number }; // how much it teaches; see learn.ts
}

export interface FeedbackBag {
  roast_class: RoastClass;
  origin?: string | null;
  decaf?: boolean;
  basket_rated_g?: number | null;
  chirp_point?: number | null;
  window_shift_s?: number; // the time of a recipe from elsewhere, until a shot tasted right
}

export type ChangeVariable = 'grind' | 'yield' | 'temperature' | 'dose';

export interface Suggestion {
  rule_id: string;
  tag: string;
  kind: 'change' | 'checklist' | 'dialed';
  title: string; // the one thing to do, e.g. "Grind 2 steps finer"
  reason: string; // what happened, e.g. "Ran 6 s fast and sour."
  explain: string; // why this change, from the JSON
  variable: ChangeVariable | null;
  checks: string[]; // things to look at first, in plain words
  checklist: string[]; // the puck prep checklist, when the rule asks for it
  note: string | null;
  roast_defect_suspected: boolean;
  time_window_s: [number, number]; // for the yield this shot actually had
  window_shift_s: number; // how far this bag's balanced shots have moved the window
  taste_unreliable: boolean; // sour turned to bitter, or back, on a small grind change
  balanced: boolean; // K liked it, even if the repeat check asked for prep first
  prep_fault: boolean; // its taste or signs point at the puck, so its time teaches nothing
  hold: ShotPlan; // the settings without this change
  next: ShotPlan;
}

type Action =
  | { kind: 'grind'; steps: number }
  | { kind: 'grind_model'; sign: 1 | -1; min: number; max: number }
  | { kind: 'temperature'; direction: 1 | -1 }
  | { kind: 'ratio'; delta: number }
  | { kind: 'checklist' }
  | { kind: 'dialed' };

const CHECKS: Record<string, string> = {
  feed_method: 'Feed the beans slowly with the motor running. Dumping them in can choke the shot.',
  dose_vs_basket: 'Weigh the dose and match it to the basket size.',
  headspace: 'Check the gap above the puck (headspace): the coffee should not touch the shower screen.',
};

function parseActionText(text: string): Action {
  const temperature = text.match(/^temperature one step (hotter|cooler)$/);
  if (temperature) return { kind: 'temperature', direction: temperature[1] === 'hotter' ? 1 : -1 };
  const change = text.match(/^(ratio|grind_steps) ([+-]?\d+(?:\.\d+)?)$/);
  if (change?.[1] === 'ratio') return { kind: 'ratio', delta: Number(change[2]) };
  if (change?.[1] === 'grind_steps') return { kind: 'grind', steps: Number(change[2]) };
  throw new Error(`Feedback action "${text}" is not one the app knows`);
}

const KNOWN_THEN = ['grind_steps', 'ratio', 'check', 'show', 'mark', 'suggest', 'next_if_still', 'next_unless_time', 'save', 'learn_window_centre_from'];

// A rule's actions in the order to try them: the first one, then next_if_still.
export function ruleActions(rule: FeedbackRule): Action[] {
  const t = rule.then;
  const unknown = Object.keys(t).find((key) => !KNOWN_THEN.includes(key));
  if (unknown) throw new Error(`Feedback rule "${rule.id}" has an action "${unknown}" the app doesn't know`);
  const actions: Action[] = [];
  if (typeof t.grind_steps === 'number' && t.grind_steps !== 0) {
    actions.push({ kind: 'grind', steps: t.grind_steps });
  } else if (typeof t.grind_steps === 'string') {
    const m = t.grind_steps.match(/^([+-])clamp\(abs\(steps_to_target\), (\d+), (\d+)\)$/);
    if (!m) throw new Error(`Feedback rule "${rule.id}" has a grind change the app can't read: ${t.grind_steps}`);
    actions.push({ kind: 'grind_model', sign: m[1] === '+' ? 1 : -1, min: Number(m[2]), max: Number(m[3]) });
  }
  if (typeof t.ratio === 'number') actions.push({ kind: 'ratio', delta: t.ratio });
  if (t.show === 'puck_prep_checklist') actions.push({ kind: 'checklist' });
  // roast_defect suggests two things. One change at a time, in this order.
  if (Array.isArray(t.suggest)) actions.push(...t.suggest.map((x) => parseActionText(String(x))));
  if (t.save === 'dialed_recipe') actions.push({ kind: 'dialed' });
  if (t.next_if_still !== undefined) {
    const later = Array.isArray(t.next_if_still) ? t.next_if_still : [t.next_if_still];
    actions.push(...later.map((x) => parseActionText(String(x))));
  }
  if (actions.length === 0) throw new Error(`Feedback rule "${rule.id}" has no action`);
  return actions;
}

type Timing = 'below_window' | 'in_window' | 'above_window';

interface Facts {
  shot: FeedbackShot;
  timing: Timing;
  offBy: number; // seconds outside the time window
  vegetalRun: number; // vegetal shots in a row, this one included
  afterExtractionIncrease: boolean; // at some point in that run
  prepChecked: Set<string>; // signs the prep checklist has been shown for
}

// The shot's cues, by the names the rules use.
function hasCue(name: string, shot: FeedbackShot): boolean {
  if (name === 'channeling_seen') return shot.channeling_seen === true;
  if (name === 'spurts') return shot.spurts === true;
  if (name === 'uneven_side') return shot.uneven_side === true;
  const drip = name.match(/^first_drip_s_lt_(\d+)$/);
  if (drip) return shot.first_drip_s != null && shot.first_drip_s < Number(drip[1]);
  throw new Error(`The feedback rules have a cue "${name}" the app doesn't know`);
}

const hasFlag = (name: string, shot: FeedbackShot) => shot.taste?.flags?.includes(name as TasteFlag) === true;

// Nothing to improve: not sour or bitter, the right strength and no flag.
const simplyBalanced = ({ taste }: FeedbackShot) => taste !== null && taste.extraction === 0 && taste.strength === 0 && !taste.flags?.length;

// Signs that only count until the prep checklist has been shown for them, and
// not at all in the cases the rule names.
interface FirstTimeSigns {
  any: string[];
  unless_time?: Timing;
  unless_balanced?: boolean;
}

// The signs in this shot that a rule only acts on the first time.
function firstTimeSigns(shot: FeedbackShot, rules: Rules): string[] {
  return rules.esp.feedback_rules.flatMap((r) => {
    const cues = ((r.if.or_first_time as FirstTimeSigns | undefined)?.any ?? []).filter((c) => hasCue(c, shot));
    const flag = r.if.flag_first_time as string | undefined;
    return flag !== undefined && hasFlag(flag, shot) ? [...cues, flag] : cues;
  });
}

function matches(rule: FeedbackRule, facts: Facts): boolean {
  const { shot, timing } = facts;
  const taste = shot.taste;
  const extraction = taste?.extraction;
  const strength = taste?.strength;
  // or_balanced_with_flag: balanced, but with a flag that points the same way
  // as this rule's extraction condition. Drying alone counts as bitter.
  const asFlag = rule.if.or_balanced_with_flag as string | undefined;
  const flagged = extraction === 0 && asFlag !== undefined && hasFlag(asFlag, shot);

  // Everything in "all" must hold, or else anything in "any".
  const all: boolean[] = [];
  const any: boolean[] = [];
  for (const [key, want] of Object.entries(rule.if)) {
    const list = want as string[];
    if (key === 'yield_lt_fraction_of_target') all.push(shot.yield_g < Number(want) * shot.plan.yield_g);
    else if (key === 'time_s_gt') all.push(shot.time_s > Number(want));
    else if (key === 'time') all.push(timing === want);
    else if (key === 'time_off_by_s_gt') all.push(facts.offBy > Number(want));
    else if (key === 'unless_balanced') all.push(!simplyBalanced(shot));
    else if (key === 'extraction') all.push(extraction === want);
    else if (key === 'extraction_le') all.push(flagged || (extraction !== undefined && extraction <= Number(want)));
    else if (key === 'extraction_ge') all.push(flagged || (extraction !== undefined && extraction >= Number(want)));
    else if (key === 'or_balanced_with_flag') continue; // part of the extraction condition
    else if (key === 'strength_le') all.push(strength !== undefined && strength <= Number(want));
    else if (key === 'strength_ge') all.push(strength !== undefined && strength >= Number(want));
    else if (key === 'flag') all.push(hasFlag(String(want), shot));
    else if (key === 'flag_first_time') all.push(hasFlag(String(want), shot) && !facts.prepChecked.has(String(want)));
    else if (key === 'consecutive_shots_ge') all.push(facts.vegetalRun >= Number(want));
    else if (key === 'after_extraction_increase') all.push(facts.afterExtractionIncrease === want);
    else if (key === 'flags_any') any.push(list.some((f) => hasFlag(f, shot)));
    else if (key === 'or_any') any.push(list.some((c) => hasCue(c, shot)));
    else if (key === 'or_first_time') {
      const signs = want as FirstTimeSigns;
      const counts = timing !== signs.unless_time && !(signs.unless_balanced && simplyBalanced(shot));
      any.push(counts && signs.any.some((c) => hasCue(c, shot) && !facts.prepChecked.has(c)));
    }
    else throw new Error(`Feedback rule "${rule.id}" has a condition "${key}" the app doesn't know`);
  }
  return (all.length > 0 && all.every(Boolean)) || any.some(Boolean);
}

// How far the bag's balanced shots have moved the time window: the middle goes
// to the time of the shot K liked, within a limit (learning.window_centre). Before
// the first of those, a recipe from elsewhere says where it is.
function windowShift(shots: FeedbackShot[], suggestions: Suggestion[], { window_shift_s: start = 0 }: FeedbackBag, rules: Rules): number {
  let sum = 0;
  let total = 0;
  shots.forEach((s, i) => {
    if (!suggestions[i].balanced || repeatGap(shots, i, rules) !== null) return;
    const weight = tasteWeight(s);
    const [low, high] = timeWindow(s.dose_g, s.yield_g, rules);
    sum += weight * (s.time_s - (low + high) / 2);
    total += weight;
  });
  const max = rules.esp.learning.window_centre.max_shift_s;
  return total > 0 ? Math.max(-max, Math.min(max, pyRound(sum / total, 1))) : start;
}

// Sour turned to bitter, or bitter to sour, after a small grind change and
// nothing else (10). Then the earlier label is the likelier mistake.
function flippedTaste(last: FeedbackShot | undefined, shot: FeedbackShot, rules: Rules): boolean {
  if (!last?.taste || !shot.taste || last.taste.extraction * shot.taste.extraction >= 0) return false;
  const moved = pyRound(Math.abs(shot.grind_setting - last.grind_setting) / rules.gear.grinder.dial.step_unit, 6);
  return moved > 0 && moved <= rules.tasting.reliability_check.max_grind_change_steps && onlyGrindChanged(last, shot, rules);
}

// Every suggested yield stays inside the widest ratio range any roast level uses.
export function yieldLimits(doseG: number, rules: Rules = defaultRules): [number, number] {
  const ranges = Object.values(rules.esp.roast_baselines).map((b) => b.ratio_range);
  return [Math.ceil(doseG * Math.min(...ranges.map((r) => r[0]))), Math.floor(doseG * Math.max(...ranges.map((r) => r[1])))];
}
export function limitYield(yieldG: number, doseG: number, rules: Rules = defaultRules): number {
  const [lowest, highest] = yieldLimits(doseG, rules);
  return Math.max(lowest, Math.min(highest, yieldG));
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const oneDecimal = (n: number) => String(pyRound(n, 1));

// A sign that the puck was uneven, in words. What K saw comes before what K
// tasted, and the first drip last.
const SIGNS: [string, (shot: FeedbackShot) => string][] = [
  ['spurts', () => 'You saw spurts'],
  ['uneven_side', () => 'One side ran faster'],
  ['channeling_seen', () => 'You saw channeling'],
  ['sour_and_bitter', () => 'It was sour and bitter at once'],
  ['harsh', () => 'It tasted harsh'],
  ['first_drip', (shot) => `The first drip came early, at ${oneDecimal(shot.first_drip_s!)} s`],
];
function signOf(shot: FeedbackShot): string {
  const seen = SIGNS.find(([name]) => (name === 'first_drip' ? shot.first_drip_s != null : shot[name as 'spurts'] === true || hasFlag(name, shot)));
  return seen ? seen[1](shot) : '';
}

function reasonFor(ruleId: string, shot: FeedbackShot, timing: Timing, offBy: number): string {
  const { extraction: e = 0, strength: s = 0 } = shot.taste ?? {};
  const ran = timing === 'in_window' ? `in time (${oneDecimal(shot.time_s)} s)` : `${oneDecimal(offBy)} s ${timing === 'below_window' ? 'fast' : 'slow'}`;
  if (ruleId === 'choked') return `${shot.yield_g < shot.plan.yield_g ? 'Only ' : ''}${oneDecimal(shot.yield_g)} g came out in ${oneDecimal(shot.time_s)} s.`;
  if (ruleId === 'channeling') return `${signOf(shot)}, and it ran ${ran}.`;
  const but = (['drying', 'salty'] as const).find((f) => hasFlag(f, shot)) ?? (s < 0 ? 'weak' : s > 0 ? 'strong' : null);
  return `Ran ${ran} and ${e < 0 ? 'sour' : e > 0 ? 'bitter' : but ? `balanced, but ${but}` : 'balanced'}.`;
}

interface Applied {
  title: string;
  variable: ChangeVariable;
  next: ShotPlan;
  increasesExtraction: boolean;
  note?: string;
}

// The plan with one thing changed, or null if that change isn't possible (the
// temperature is already at its limit, or the burrs are as fine as is safe).
function applyAction(
  action: Action,
  shot: FeedbackShot,
  window: [number, number],
  kept: ShotPlan, // the settings that carry over
  bag: FeedbackBag,
  sensitivity: () => number, // how much a grind step changes the time
  rules: Rules,
): Applied | null {
  const { esp, gear } = rules;

  if (action.kind === 'grind' || action.kind === 'grind_model') {
    const max = esp.guardrails.max_grind_change_steps_per_shot;
    let steps: number;
    if (action.kind === 'grind') {
      steps = Math.max(-max, Math.min(max, action.steps));
    } else {
      const target = logFlow((window[0] + window[1]) / 2, shot.first_drip_s, rules);
      const size = Math.abs(stepsToTarget(logFlow(shot.time_s, shot.first_drip_s, rules), target, sensitivity()));
      steps = action.sign * Math.min(max, Math.max(action.min, Math.min(action.max, size)));
    }
    const { dial } = gear.grinder;
    const resolution = dial.recommended_resolution;
    let wanted = roundTo(shot.grind_setting + dial.step_unit * steps, resolution);
    // Rounding to a mark on the dial must not go past the largest change.
    if (pyRound(Math.abs(wanted - shot.grind_setting) / dial.step_unit, 6) > max) {
      wanted = pyRound(wanted - Math.sign(steps) * resolution, 2);
    }
    const setting = Math.min(dial.max, Math.max(finestSetting(bag.chirp_point, rules), wanted));
    const moved = pyRound((setting - shot.grind_setting) / dial.step_unit, 1);
    if (moved === 0 || Math.sign(moved) !== Math.sign(steps)) return null;
    return {
      title: `Grind ${plural(Math.abs(moved), 'step')} ${moved < 0 ? 'finer' : 'coarser'}`,
      variable: 'grind',
      next: { ...kept, grind_setting: setting },
      increasesExtraction: moved < 0,
    };
  }

  if (action.kind === 'ratio') {
    // From the ratio this shot really had, because that is what K tasted. When
    // the shot missed its target by a lot, going back to the target is already
    // the change, so "longer" never lands below it and "shorter" never above.
    const wanted = pyRound(kept.dose_g * (shot.yield_g / shot.dose_g + action.delta));
    const longer = action.delta > 0;
    const yieldG = limitYield(longer ? Math.max(kept.yield_g, wanted) : Math.min(kept.yield_g, wanted), kept.dose_g, rules);
    if (longer ? yieldG <= shot.yield_g : yieldG >= shot.yield_g) return null;
    return {
      title: `Pull a ${longer ? 'longer' : 'shorter'} shot: ${yieldG} g in the cup`,
      variable: 'yield',
      next: { ...kept, yield_g: yieldG },
      increasesExtraction: longer,
    };
  }

  if (action.kind === 'temperature') {
    const from: TcaState = { preset: kept.tca_preset, level: kept.flush_level };
    const to = stepTemperature(from, action.direction, { roast_class: bag.roast_class, warmup_minutes: shot.warmup_minutes }, rules);
    if (!to) return null;
    const what = to.preset === from.preset ? `flush level ${to.level}` : `preset ${to.preset}, flush level ${to.level}`;
    return {
      title: `Brew one step ${action.direction > 0 ? 'hotter' : 'cooler'}: ${what}`,
      variable: 'temperature',
      next: { ...kept, tca_preset: to.preset, flush_level: to.level },
      increasesExtraction: action.direction > 0,
      note: to.preset === from.preset ? undefined : `Set preset ${to.preset} the next time you switch the machine on. It can't be changed while the machine is running, so keep preset ${from.preset} until then.`,
    };
  }
  return null;
}

// Why an action wasn't possible.
function cannot(action: Action): string {
  if (action.kind === 'temperature') return `The temperature can't go any ${action.direction > 0 ? 'hotter' : 'cooler'} for this coffee.`;
  if (action.kind === 'ratio') return `The shot is already as ${action.delta > 0 ? 'long' : 'short'} as the recipes in this app go.`;
  return 'The grinder is already as fine as is safe.';
}

// The settings that stay the same after a shot. Grind, preset and flush carry
// over as K used them. Dose and yield carry over as planned, because small
// misses on the scale aren't decisions.
function carriedOver(
  shot: FeedbackShot,
  skipped: Suggestion | undefined, // the last suggestion, if K didn't follow it
  lastKept: ShotPlan | undefined,
  otherDrink: boolean, // each drink has its own yield, so the plans can't be compared
  bag: FeedbackBag,
  rules: Rules,
): { keep: ShotPlan; note: string | null } {
  const keep: ShotPlan = {
    dose_g: shot.plan.dose_g,
    yield_g: shot.plan.yield_g,
    grind_setting: shot.grind_setting,
    tca_preset: shot.tca_preset,
    flush_level: shot.flush_level,
  };
  // If the plan included a dose or yield change K skipped, take it out again,
  // or the next suggestion would change two things at once. The plan may not
  // include it when an older shot was edited afterwards.
  if (skipped && lastKept && (skipped.variable === 'dose' || skipped.variable === 'yield')) {
    const key = skipped.variable === 'dose' ? 'dose_g' : 'yield_g';
    const planned = shot.plan[key];
    if (otherDrink || Math.abs(planned - skipped.next[key]) < Math.abs(planned - lastKept[key])) {
      keep.dose_g = pyRound(keep.dose_g - (skipped.next.dose_g - lastKept.dose_g), 1);
      keep.yield_g -= skipped.next.yield_g - lastKept.yield_g;
      if (otherDrink) keep.yield_g = limitYield(keep.yield_g, keep.dose_g, rules);
    }
  }
  // Never repeat a setting the guardrails wouldn't suggest.
  const notes: string[] = [];
  const finest = finestSetting(bag.chirp_point, rules);
  if (keep.grind_setting < finest) {
    keep.grind_setting = finest;
    notes.push(`Go back to grind ${finest} as well: finer than that is too close to where the burrs touch.`);
  }
  const state = allowedState({ preset: keep.tca_preset, level: keep.flush_level }, { roast_class: bag.roast_class, warmup_minutes: shot.warmup_minutes }, rules);
  if (state.preset !== keep.tca_preset) {
    notes.push(`Go back to preset ${state.preset} as well: preset ${keep.tca_preset} is only for very light roasts on a fully warm machine.`);
    keep.tca_preset = state.preset;
    keep.flush_level = state.level;
  }
  return { keep, note: notes.length ? notes.join(' ') : null };
}

const degrees = (p: { tca_preset: number; flush_level: FlushLevel }, rules: Rules) => stateDegrees({ preset: p.tca_preset, level: p.flush_level }, rules);

// Did K follow the last suggestion? Yes if this shot landed nearer the
// suggested value than the old one. A checklist changes no setting, so it
// counts as done.
function wasApplied(last: Suggestion, lastShot: FeedbackShot, shot: FeedbackShot, rules: Rules): boolean {
  const nearer = (now: number, wanted: number, before: number) => Math.abs(now - wanted) < Math.abs(now - before);
  switch (last.variable) {
    case 'grind':
      return nearer(shot.grind_setting, last.next.grind_setting, lastShot.grind_setting);
    case 'yield': {
      if (shot.drink_type === lastShot.drink_type) return nearer(shot.yield_g, last.next.yield_g, lastShot.yield_g);
      // Another drink has its own usual yield, so compare with this shot's plan,
      // which already includes the change.
      const change = last.next.yield_g - lastShot.yield_g;
      return nearer(shot.yield_g, shot.plan.yield_g, shot.plan.yield_g - change);
    }
    case 'dose':
      return nearer(shot.dose_g, last.next.dose_g, lastShot.dose_g);
    case 'temperature':
      return nearer(degrees(shot, rules), degrees(last.next, rules), degrees(lastShot, rules));
    default:
      return true;
  }
}

// The suggestion after each shot of one bag, oldest shot first.
export function replayFeedback(shots: FeedbackShot[], bag: FeedbackBag, rules: Rules = defaultRules): Suggestion[] {
  const { esp } = rules;
  const ordered = [...esp.feedback_rules].sort((a, b) => a.order - b.order);
  const choked = ordered.find((r) => r.id === 'choked');
  const out: Suggestion[] = [];
  let step = 0; // which of the rule's actions the last suggestion used
  let vegetalRun = 0;
  let raisedInRun = false; // extraction went up during the run of vegetal shots
  let defectStep = 0; // how far the roast defect advice got in that run
  let chokedShots = 0;
  let doseLowered = false; // the fines rule lowers the dose once per bag
  let lastIncreased = false; // the last suggestion was meant to raise extraction
  let lastKept: ShotPlan | undefined; // what the last suggestion started from
  const prepChecked = new Set<string>();

  // Every time counted from lever up.
  const timed = shots.map((s) => ({ ...s, time_s: timeFromLeverUp(s, rules), timer_source: 'lever_up' as const }));
  timed.forEach((shot, i) => {
    const soFar = timed.slice(0, i + 1); // a suggestion only knows the shots before it
    const window = shiftWindow(timeWindow(shot.dose_g, shot.yield_g, rules), out[i - 1]?.window_shift_s ?? bag.window_shift_s ?? 0);
    const timing: Timing =
      shot.time_s < window[0] ? 'below_window' : shot.time_s > window[1] ? 'above_window' : 'in_window';
    const offBy = pyRound(Math.max(0, window[0] - shot.time_s, shot.time_s - window[1]), 1);
    const last = out[i - 1];
    const lastShot = timed[i - 1];
    const applied = last !== undefined && wasApplied(last, lastShot, shot, rules);
    vegetalRun = shot.taste?.flags?.includes('vegetal') ? vegetalRun + 1 : 0;
    const raised =
      lastShot !== undefined &&
      ((applied && lastIncreased) ||
        shot.grind_setting < lastShot.grind_setting ||
        degrees(shot, rules) > degrees(lastShot, rules));

    if (vegetalRun <= 1) {
      raisedInRun = false;
      defectStep = 0;
    } else if (raised) raisedInRun = true;
    if (applied && last.variable === 'dose') doseLowered = true;
    // A sign that went away counts as new if it comes back.
    const signs = firstTimeSigns(shot, rules);
    for (const sign of prepChecked) if (!signs.includes(sign)) prepChecked.delete(sign);

    const facts: Facts = { shot, timing, offBy, vegetalRun, afterExtractionIncrease: raisedInRun, prepChecked };
    // No taste means K said it choked, whatever the numbers were.
    const rule = shot.taste === null ? choked : ordered.find((r) => matches(r, facts));
    if (!rule) throw new Error('No feedback rule covers this shot');
    const actions = ruleActions(rule);

    // next_if_still: move on only if the last suggestion was tried and the same
    // rule still applies, and the rule doesn't hold it back after such a time
    // (next_unless_time). A dialed or checklist-only rule has one action.
    const isDefect = rule.id === 'roast_defect';
    if (isDefect) {
      if (last?.rule_id === rule.id && applied) defectStep += 1;
      step = defectStep;
    } else {
      const again = last?.rule_id === rule.id && timing !== rule.then.next_unless_time;
      step = again ? Math.min(step + (applied ? 1 : 0), actions.length - 1) : 0;
    }

    const { keep, note: keepNote } = carriedOver(shot, applied ? undefined : last, lastKept, shot.drink_type !== lastShot?.drink_type, bag, rules);
    lastKept = keep;
    const suggestion: Suggestion = {
      rule_id: rule.id,
      // feedback_rules carry no tags of their own; 07 marks the whole loop heuristic.
      tag: esp.feedback_rules_tag,
      kind: 'checklist',
      title: 'Check your puck prep, then pull the same recipe again',
      reason: reasonFor(rule.id, shot, timing, offBy),
      explain: rule.explain,
      variable: null,
      checks: ((rule.then.check as string[] | undefined) ?? []).map((c) => CHECKS[c] ?? c),
      checklist: [],
      note: keepNote,
      roast_defect_suspected: rule.then.mark === 'roast_defect_suspected',
      time_window_s: window,
      window_shift_s: 0, // worked out below, once this shot is judged
      taste_unreliable: flippedTaste(lastShot, shot, rules),
      balanced: actions[0].kind === 'dialed',
      prep_fault: rule.id === 'channeling',
      hold: keep,
      next: keep,
    };
    lastIncreased = false;

    const use = (change: Applied) => {
      suggestion.kind = 'change';
      suggestion.title = change.title;
      suggestion.variable = change.variable;
      suggestion.next = change.next;
      if (change.note) suggestion.note = [suggestion.note, change.note].filter(Boolean).join(' ');
      lastIncreased = change.increasesExtraction;
    };

    if (rule.id === 'choked') chokedShots += 1;
    const fines = esp.fines_choke_rule;
    const finesProne = fines.when.origin_any.includes(bag.origin ?? '') || (fines.when.or_decaf && bag.decaf === true);
    const rated = bag.basket_rated_g ?? esp.default_recipe.dose_g;
    const lowerDose = pyRound(Math.max(rated + esp.dose_rules.limits_vs_rating_g[0], keep.dose_g + fines.then.dose_g), 1);

    // Two shots pulled the same way should take the same time. If they don't, no
    // recipe change can be judged, so prep comes first (guardrails). Asked once:
    // after that the taste rules go on, though the shots still don't teach. A
    // shot whose own rule already asks for prep keeps that reason, and one that
    // tasted right needs no advice.
    const gap = repeatGap(soFar, i, rules);
    const fixPrep = gap !== null && rule.id !== 'choked' && !suggestion.balanced && actions[step]?.kind !== 'checklist' && last?.rule_id !== 'repeatability_check';

    if (fixPrep) {
      step = 0;
      suggestion.rule_id = 'repeatability_check';
      suggestion.tag = esp.guardrails.tag;
      suggestion.reason = `Pulled the same way as an earlier shot, but the time was ${oneDecimal(gap)} s different.`;
      suggestion.explain = 'That usually means the puck was uneven. The app learns nothing from these shots until a repeat agrees.';
      suggestion.checks = [];
      suggestion.roast_defect_suspected = false;
      suggestion.checklist = esp.puck_prep_checklist;
    } else if (rule.id === 'choked' && finesProne && !doseLowered && chokedShots >= fines.when.choked_shots_in_bag_ge && lowerDose < keep.dose_g) {
      const ratio = keep.yield_g / keep.dose_g;
      suggestion.tag = fines.tag;
      suggestion.explain = 'This kind of coffee makes many fines and can choke even after grinding coarser, so lower the dose first.';
      use({
        title: `Lower the dose to ${lowerDose} g`,
        variable: 'dose',
        next: { ...keep, dose_g: lowerDose, yield_g: pyRound(lowerDose * ratio) },
        increasesExtraction: false,
      });
    } else {
      // Try this rule's current action. If it can't be done, go to the next one.
      for (; step < actions.length; step++) {
        const action = actions[step];
        if (action.kind === 'dialed') {
          suggestion.kind = 'dialed';
          suggestion.title = 'Dialed in';
          // Small misses on the scale stay out of the recipe, or they would add
          // up. Another dose or yield than planned is the recipe K liked.
          const close = Math.abs(shot.dose_g - keep.dose_g) <= esp.same_inputs.dose_g + 1e-9 && Math.abs(shot.yield_g - keep.yield_g) <= esp.yield_tolerance_g.value;
          suggestion.next = close ? keep : { ...keep, dose_g: shot.dose_g, yield_g: shot.yield_g };
          break;
        }
        if (action.kind === 'checklist') {
          suggestion.checklist = esp.puck_prep_checklist;
          suggestion.prep_fault = true;
          break;
        }
        const change = applyAction(action, shot, window, keep, bag, () => fitSensitivity(soFar, shot.grind_rpm ?? null, rules).b, rules);
        if (change) {
          suggestion.explain = rule.explain_next?.[step - 1] ?? rule.explain;
          use(change);
          break;
        }
        suggestion.note = [keepNote, cannot(action)].filter(Boolean).join(' ');
      }
      if (step >= actions.length) {
        step = actions.length - 1;
        if (isDefect) {
          suggestion.title = 'Stop adjusting: it\'s probably the roast';
        } else if (rule.if.extraction === 0) {
          // Balanced already; prep isn't the problem.
          suggestion.title = 'Keep this recipe';
        } else suggestion.checklist = esp.puck_prep_checklist;
      }
    }
    if (suggestion.checklist.length > 0) signs.forEach((s) => prepChecked.add(s));
    // Its time says something about the puck, not about the grind.
    if (suggestion.prep_fault) timed[i] = { ...shot, weight: { time: 0, taste: tasteWeight(shot) } };
    out.push(suggestion);
    suggestion.window_shift_s = windowShift(soFar, out, bag, rules);
  });
  return out;
}
