// What to change after a shot (07, step 4). The ordered rules in
// espresso_rules.json decide; this file only reads their conditions and
// actions. It throws on a condition or action it doesn't know, as features()
// does, so a new rule can't be silently ignored.
//
// Nothing here is stored. The app replays a bag's shots from the first one, so
// editing or deleting a shot in History corrects every later suggestion.
import { finestSetting } from './espresso';
import { pyRound, roundTo } from './round';
import { defaultRules, type FeedbackRule, type Rules } from './rules';
import { stepTemperature, tcaStates, type TcaState } from './tca';
import type { FlushLevel, RoastClass } from './types';
import { timeWindow } from './window';

export type TasteFlag = 'sour_and_bitter' | 'drying' | 'vegetal' | 'harsh' | 'salty' | 'stale';

export interface Taste {
  extraction: number; // -2 very sour, 0 balanced, +2 very bitter
  strength: number; // -2 weak, +2 intense
  flags?: TasteFlag[];
  tasted_in?: 'straight' | 'milk' | 'iced';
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
  channeling_seen?: boolean;
  spurts?: boolean | null;
  warmup_minutes?: number | null;
  drink_type?: string;
  plan: ShotPlan; // what the app had asked for
}

export interface FeedbackBag {
  roast_class: RoastClass;
  origin?: string | null;
  decaf?: boolean;
  basket_rated_g?: number | null;
  chirp_point?: number | null;
}

export type ChangeVariable = 'grind' | 'yield' | 'temperature' | 'dose';

export interface Suggestion {
  rule_id: string;
  tag: string;
  kind: 'change' | 'checklist' | 'dialed';
  title: string; // the one thing to do, e.g. "Grind 2 steps finer"
  reason: string; // what happened, e.g. "Ran 6 s fast and sour."
  explain: string; // the rule's own explanation, from the JSON
  variable: ChangeVariable | null;
  checks: string[]; // things to look at first, in plain words
  checklist: string[]; // the puck prep checklist, when the rule asks for it
  note: string | null;
  roast_defect_suspected: boolean;
  time_window_s: [number, number]; // for the yield this shot actually had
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
  headspace: 'Check headspace: the puck should not touch the shower screen.',
};

function parseActionText(text: string): Action {
  const temperature = text.match(/^temperature one step (hotter|cooler)$/);
  if (temperature) return { kind: 'temperature', direction: temperature[1] === 'hotter' ? 1 : -1 };
  const change = text.match(/^(ratio|grind_steps) ([+-]?\d+(?:\.\d+)?)$/);
  if (change?.[1] === 'ratio') return { kind: 'ratio', delta: Number(change[2]) };
  if (change?.[1] === 'grind_steps') return { kind: 'grind', steps: Number(change[2]) };
  throw new Error(`Feedback action "${text}" is not one the app knows`);
}

const KNOWN_THEN = ['grind_steps', 'ratio', 'check', 'show', 'mark', 'suggest', 'next_if_still', 'save', 'learn_window_centre_from'];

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
  // roast_defect suggests two things. One change at a time: the first is the
  // suggestion and the second is mentioned as the alternative.
  if (Array.isArray(t.suggest)) actions.push(parseActionText(String(t.suggest[0])));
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
  vegetalRun: number; // vegetal shots in a row, this one included
  afterExtractionIncrease: boolean;
}

function matches(rule: FeedbackRule, facts: Facts): boolean {
  const { shot, timing } = facts;
  const taste = shot.taste;
  const flags = taste?.flags ?? [];
  const extraction = taste?.extraction;
  const strength = taste?.strength;

  const cue = (name: string): boolean => {
    if (name === 'channeling_seen') return shot.channeling_seen === true;
    if (name === 'spurts') return shot.spurts === true;
    const drip = name.match(/^first_drip_s_lt_(\d+)$/);
    if (drip) return shot.first_drip_s != null && shot.first_drip_s < Number(drip[1]);
    throw new Error(`Feedback rule "${rule.id}" has a cue "${name}" the app doesn't know`);
  };

  // Everything in "all" must hold, or else anything in "any".
  const all: boolean[] = [];
  const any: boolean[] = [];
  for (const [key, want] of Object.entries(rule.if)) {
    const list = want as string[];
    if (key === 'yield_lt_fraction_of_target') all.push(shot.yield_g < Number(want) * shot.plan.yield_g);
    else if (key === 'time_s_gt') all.push(shot.time_s > Number(want));
    else if (key === 'time') all.push(timing === want);
    else if (key === 'extraction') all.push(extraction === want);
    else if (key === 'extraction_le') all.push(extraction !== undefined && extraction <= Number(want));
    else if (key === 'extraction_ge') all.push(extraction !== undefined && extraction >= Number(want));
    else if (key === 'strength_le') all.push(strength !== undefined && strength <= Number(want));
    else if (key === 'strength_ge') all.push(strength !== undefined && strength >= Number(want));
    else if (key === 'flag') all.push(flags.includes(want as TasteFlag));
    else if (key === 'consecutive_shots_ge') all.push(facts.vegetalRun >= Number(want));
    else if (key === 'after_extraction_increase') all.push(facts.afterExtractionIncrease === want);
    else if (key === 'flags_any' || key === 'or_flags_any') any.push(list.some((f) => flags.includes(f as TasteFlag)));
    else if (key === 'or_any') any.push(list.some(cue));
    else throw new Error(`Feedback rule "${rule.id}" has a condition "${key}" the app doesn't know`);
  }
  return (all.length > 0 && all.every(Boolean)) || any.some(Boolean);
}

// Grind steps between this shot and the middle of its window, from the
// sensitivity model. Positive means the shot ran slow.
function stepsToTarget(shot: FeedbackShot, window: [number, number], rules: Rules): number {
  const model = rules.esp.sensitivity_model;
  const drip = shot.first_drip_s ?? model.first_drip_default_s;
  // Number.EPSILON keeps the logarithm finite; the result is clamped anyway.
  const flow = (t: number) => Math.log(Math.max(t - drip, Number.EPSILON));
  return pyRound((flow(shot.time_s) - flow((window[0] + window[1]) / 2)) / model.b_prior_per_step);
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const oneDecimal = (n: number) => String(pyRound(n, 1));

function reasonFor(ruleId: string, shot: FeedbackShot, timing: Timing, window: [number, number]): string {
  const e = shot.taste?.extraction ?? 0;
  const taste = e < 0 ? 'sour' : e > 0 ? 'bitter' : 'balanced';
  if (ruleId === 'choked') return `Only ${oneDecimal(shot.yield_g)} g came out in ${oneDecimal(shot.time_s)} s.`;
  if (timing === 'below_window') return `Ran ${oneDecimal(window[0] - shot.time_s)} s fast and ${taste}.`;
  if (timing === 'above_window') return `Ran ${oneDecimal(shot.time_s - window[1])} s slow and ${taste}.`;
  return `Ran in time (${oneDecimal(shot.time_s)} s) and ${taste}.`;
}

interface Applied {
  title: string;
  variable: ChangeVariable;
  next: ShotPlan;
  increasesExtraction: boolean;
}

// The plan with one thing changed, or null if that change isn't possible (the
// temperature is already at its limit, or the burrs are as fine as is safe).
function applyAction(
  action: Action,
  shot: FeedbackShot,
  window: [number, number],
  bag: FeedbackBag,
  rules: Rules,
): Applied | null {
  const { esp, gear } = rules;
  // Settings carry over as K used them; dose and yield carry over as planned,
  // because small misses on the scale aren't decisions.
  const kept: ShotPlan = {
    dose_g: shot.plan.dose_g,
    yield_g: shot.plan.yield_g,
    grind_setting: shot.grind_setting,
    tca_preset: shot.tca_preset,
    flush_level: shot.flush_level,
  };

  if (action.kind === 'grind' || action.kind === 'grind_model') {
    const max = esp.guardrails.max_grind_change_steps_per_shot;
    let steps: number;
    if (action.kind === 'grind') {
      steps = Math.max(-max, Math.min(max, action.steps));
    } else {
      const size = Math.abs(stepsToTarget(shot, window, rules));
      steps = action.sign * Math.min(max, Math.max(action.min, Math.min(action.max, size)));
    }
    const { dial } = gear.grinder;
    const wanted = roundTo(shot.grind_setting + dial.step_unit * steps, dial.recommended_resolution);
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
    // From the ratio this shot really had, because that is what K tasted.
    const ratio = shot.yield_g / shot.dose_g + action.delta;
    const yieldG = pyRound(kept.dose_g * ratio);
    return {
      title: `Pull a ${action.delta > 0 ? 'longer' : 'shorter'} shot: stop at ${yieldG} g`,
      variable: 'yield',
      next: { ...kept, yield_g: yieldG },
      increasesExtraction: action.delta > 0,
    };
  }

  if (action.kind === 'temperature') {
    const from: TcaState = { preset: shot.tca_preset, level: shot.flush_level };
    const to = stepTemperature(from, action.direction, { roast_class: bag.roast_class, warmup_minutes: shot.warmup_minutes }, rules);
    if (!to) return null;
    const what = to.preset === from.preset ? `${to.level} flush on preset ${to.preset}` : `preset ${to.preset} with the ${to.level} flush`;
    return {
      title: `Brew one step ${action.direction > 0 ? 'hotter' : 'cooler'}: ${what}`,
      variable: 'temperature',
      next: { ...kept, tca_preset: to.preset, flush_level: to.level },
      increasesExtraction: action.direction > 0,
    };
  }
  return null;
}

const stateIndex = (preset: number, level: FlushLevel, rules: Rules) =>
  tcaStates(rules).findIndex((s) => s.preset === preset && s.level === level);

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
      return nearer(
        stateIndex(shot.tca_preset, shot.flush_level, rules),
        stateIndex(last.next.tca_preset, last.next.flush_level, rules),
        stateIndex(lastShot.tca_preset, lastShot.flush_level, rules),
      );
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
  let chokedShots = 0;
  let lastIncreased = false; // the last suggestion was meant to raise extraction

  shots.forEach((shot, i) => {
    const window = timeWindow(shot.dose_g, shot.yield_g, rules);
    const timing: Timing =
      shot.time_s < window[0] ? 'below_window' : shot.time_s > window[1] ? 'above_window' : 'in_window';
    const last = out[i - 1];
    const lastShot = shots[i - 1];
    const applied = last !== undefined && wasApplied(last, lastShot, shot, rules);
    vegetalRun = shot.taste?.flags?.includes('vegetal') ? vegetalRun + 1 : 0;
    const afterExtractionIncrease =
      lastShot !== undefined &&
      ((applied && lastIncreased) ||
        shot.grind_setting < lastShot.grind_setting ||
        stateIndex(shot.tca_preset, shot.flush_level, rules) >
          stateIndex(lastShot.tca_preset, lastShot.flush_level, rules));

    const facts: Facts = { shot, timing, vegetalRun, afterExtractionIncrease };
    // No taste means K said it choked, whatever the numbers were.
    const rule = shot.taste === null ? choked : ordered.find((r) => matches(r, facts));
    if (!rule) throw new Error('No feedback rule covers this shot');
    const actions = ruleActions(rule);

    // next_if_still: move on only if the last suggestion was tried and the same
    // rule still applies. A dialed or checklist-only rule has one action.
    step = last?.rule_id === rule.id ? Math.min(step + (applied ? 1 : 0), actions.length - 1) : 0;

    const keep: ShotPlan = {
      dose_g: shot.plan.dose_g,
      yield_g: shot.plan.yield_g,
      grind_setting: shot.grind_setting,
      tca_preset: shot.tca_preset,
      flush_level: shot.flush_level,
    };
    const suggestion: Suggestion = {
      rule_id: rule.id,
      // feedback_rules carry no tags of their own; 07 marks the whole loop heuristic.
      tag: esp.feedback_rules_tag,
      kind: 'checklist',
      title: 'Check your puck prep, then pull the same recipe again',
      reason: reasonFor(rule.id, shot, timing, window),
      explain: rule.explain,
      variable: null,
      checks: ((rule.then.check as string[] | undefined) ?? []).map((c) => CHECKS[c] ?? c),
      checklist: [],
      note: null,
      roast_defect_suspected: rule.then.mark === 'roast_defect_suspected',
      time_window_s: window,
      next: keep,
    };
    lastIncreased = false;

    const use = (change: Applied) => {
      suggestion.kind = 'change';
      suggestion.title = change.title;
      suggestion.variable = change.variable;
      suggestion.next = change.next;
      lastIncreased = change.increasesExtraction;
    };

    if (rule.id === 'choked') chokedShots += 1;
    const fines = esp.fines_choke_rule;
    const finesProne = fines.when.origin_any.includes(bag.origin ?? '') || (fines.when.or_decaf && bag.decaf === true);
    const rated = bag.basket_rated_g ?? esp.default_recipe.dose_g;
    const lowerDose = pyRound(Math.max(rated + esp.dose_rules.limits_vs_rating_g[0], keep.dose_g + fines.then.dose_g), 1);

    if (rule.id === 'choked' && finesProne && chokedShots >= fines.when.choked_shots_in_bag_ge && lowerDose < keep.dose_g) {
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
          suggestion.next = { ...keep, dose_g: shot.dose_g, yield_g: shot.yield_g };
          break;
        }
        if (action.kind === 'checklist') {
          suggestion.checklist = esp.puck_prep_checklist;
          break;
        }
        const change = applyAction(action, shot, window, bag, rules);
        if (change) {
          use(change);
          break;
        }
        suggestion.note =
          action.kind === 'temperature'
            ? `The temperature can't go any ${action.direction > 0 ? 'hotter' : 'cooler'} for this coffee.`
            : 'The grinder is already as fine as is safe.';
      }
      if (step >= actions.length) {
        step = actions.length - 1;
        suggestion.checklist = esp.puck_prep_checklist;
      }
      if (rule.id === 'roast_defect' && Array.isArray(rule.then.suggest) && rule.then.suggest.length > 1) {
        suggestion.note = `If that doesn't help, try: ${String(rule.then.suggest[1])}.`;
      }
    }
    out.push(suggestion);
  });
  return out;
}
