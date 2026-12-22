// What to change after a filter brew (07, step 4). It works like feedback.ts:
// the ordered rules in filter_rules.json decide, this file only reads their
// conditions and actions, and it throws on one it doesn't know. Nothing here is
// stored. The app replays a bag's brews from the first one, so editing or
// deleting a brew corrects every later suggestion.
import { finestSetting } from './espresso';
import type { Taste, TasteFlag } from './feedback';
import { ceilTo, pyRound, roundTo } from './round';
import { defaultRules, type FeedbackRule, type Rules } from './rules';

export const DRAWDOWNS = ['fast', 'normal', 'slow', 'stalled'] as const;
export type Drawdown = (typeof DRAWDOWNS)[number];

// The settings a brew aims for.
export interface BrewPlan {
  dose_g: number;
  water_g: number;
  water_temp_c: number;
  grind_setting: number;
}

export interface FeedbackBrew extends BrewPlan {
  drawdown: Drawdown;
  total_time_s: number | null; // from the first pour until it has drained
  taste: Taste;
  plan: BrewPlan; // what the app had asked for
}

export interface BrewBag {
  process?: string | null;
  recipe_id: string;
  chirp_point?: number | null;
}

export type BrewVariable = 'grind' | 'dose' | 'temperature';

export interface BrewSuggestion {
  rule_id: string; // 'no_match' when no rule covers the brew
  tag: string;
  kind: 'change' | 'technique' | 'dialed' | 'none';
  title: string; // the one thing to do, e.g. "Grind 5 steps finer"
  reason: string; // what happened, e.g. "Drained fast and tasted sour."
  explain: string; // the rule's own explanation, from the JSON
  variable: BrewVariable | null;
  technique: string[]; // how to pour, when the rule asks for it
  note: string | null;
  balanced: boolean;
  hold: BrewPlan; // the settings without this change
  next: BrewPlan;
}

// --- Time --------------------------------------------------------------------

// "3:15-4:15" as [195, 255], or null for a recipe without a total time.
export function totalTimeRange(recipeId: string, rules: Rules = defaultRules): [number, number] | null {
  const text = rules.fil.recipes.find((r) => r.id === recipeId)?.target_total;
  if (!text) return null;
  const ends = text.split('-').map((t) => {
    const [minutes, seconds] = t.split(':').map(Number);
    return minutes * 60 + seconds;
  });
  return [ends[0], ends.at(-1)!];
}

// A first guess of the drawdown from the total time (drawdown_from_time).
export function drawdownFromTime(seconds: number | null, recipeId: string, rules: Rules = defaultRules): Drawdown | null {
  const target = totalTimeRange(recipeId, rules);
  if (seconds === null || !target) return null;
  if (seconds < target[0]) return 'fast';
  if (seconds <= target[1]) return 'normal';
  return seconds - target[1] > rules.fil.grind_step_defaults.large_miss_threshold_s ? 'stalled' : 'slow';
}

// --- Reading the rules ---------------------------------------------------------

type Action =
  | { kind: 'grind'; steps: number; large?: { miss: 'short' | 'long'; over_s: number; steps: number } }
  | { kind: 'revert' }
  | { kind: 'ratio'; delta: number }
  | { kind: 'temperature'; delta: number }
  | { kind: 'technique'; name: string }
  | { kind: 'dialed' };

function technique(name: string, rules: Rules): Action {
  if (!rules.fil.techniques[name]) throw new Error(`filter_rules.json has no technique "${name}"`);
  return { kind: 'technique', name };
}

function parseStep(text: string, rules: Rules): Action {
  const [what, value] = text.split(' ');
  if (what === 'technique') return technique(value, rules);
  const amount = Number(value);
  if (Number.isFinite(amount) && amount !== 0) {
    if (what === 'grind_steps') return { kind: 'grind', steps: amount };
    if (what === 'temp_c') return { kind: 'temperature', delta: amount };
    if (what === 'ratio') return { kind: 'ratio', delta: amount };
  }
  throw new Error(`Filter feedback step "${text}" is not one the app knows`);
}

const KNOWN_THEN = ['grind_steps', 'if_total_time_short_by_s_gt', 'if_total_time_long_by_s_gt', 'then_grind_steps', 'ratio', 'technique', 'save', 'next_if_still', 'note'];

// A rule's actions in the order to try them: the first one, then next_if_still.
function actionsOf(rule: FeedbackRule, rules: Rules): Action[] {
  const t = rule.then;
  const unknown = Object.keys(t).find((key) => !KNOWN_THEN.includes(key));
  if (unknown) throw new Error(`Filter feedback rule "${rule.id}" has an action "${unknown}" the app doesn't know`);
  const actions: Action[] = [];
  if (t.grind_steps === 'revert_last') actions.push({ kind: 'revert' });
  else if (typeof t.grind_steps === 'number') {
    const short = t.if_total_time_short_by_s_gt as number | undefined;
    const over = short ?? (t.if_total_time_long_by_s_gt as number | undefined);
    actions.push({
      kind: 'grind',
      steps: t.grind_steps,
      ...(over === undefined ? {} : { large: { miss: short === undefined ? 'long' : 'short', over_s: over, steps: Number(t.then_grind_steps) } as const }),
    });
  }
  if (typeof t.ratio === 'number') actions.push({ kind: 'ratio', delta: t.ratio });
  if (typeof t.technique === 'string') actions.push(technique(t.technique, rules));
  if (t.save === 'dialed_recipe') actions.push({ kind: 'dialed' });
  if (t.next_if_still !== undefined) actions.push(...[t.next_if_still].flat().map((x) => parseStep(String(x), rules)));
  if (actions.length === 0) throw new Error(`Filter feedback rule "${rule.id}" has no action`);
  return actions;
}

const hasFlag = (brew: FeedbackBrew, flag: string) => brew.taste.flags?.includes(flag as TasteFlag) === true;

function matches(rule: FeedbackRule, brew: FeedbackBrew, before: FeedbackBrew | undefined, bag: BrewBag): boolean {
  const { extraction, strength } = brew.taste;
  return Object.entries(rule.if).every(([key, want]) => {
    if (key === 'drawdown') return brew.drawdown === want;
    if (key === 'extraction') return extraction === want;
    if (key === 'extraction_le') return extraction <= Number(want);
    if (key === 'extraction_ge') return extraction >= Number(want);
    if (key === 'strength') return strength === want;
    if (key === 'strength_le') return strength <= Number(want);
    if (key === 'strength_ge') return strength >= Number(want);
    if (key === 'flags_any') return (want as string[]).some((f) => hasFlag(brew, f));
    if (key === 'process_any') return (want as string[]).includes(bag.process ?? '');
    if (key === 'previous_change' && want === 'finer') return before !== undefined && brew.grind_setting < before.grind_setting;
    throw new Error(`Filter feedback rule "${rule.id}" has a condition "${key}" the app doesn't know`);
  });
}

// --- Words ---------------------------------------------------------------------

const SPEED: Record<Drawdown, string> = { fast: 'Drained fast', normal: 'Drained at a normal speed', slow: 'Drained slowly', stalled: 'Stalled' };

function reasonFor(brew: FeedbackBrew): string {
  const { extraction, strength } = brew.taste;
  const taste = extraction < 0 ? 'sour' : extraction > 0 ? 'bitter' : 'balanced';
  const extra = [strength < 0 && 'weak', strength > 0 && 'intense', hasFlag(brew, 'drying') && 'drying'].filter(Boolean).join(' and ');
  const cup = hasFlag(brew, 'sour_and_bitter') ? 'sour and bitter at once' : extra ? `${taste} ${extraction === 0 ? 'but' : 'and'} ${extra}` : taste;
  return `${SPEED[brew.drawdown]} and tasted ${cup}.`;
}

// --- One change ------------------------------------------------------------------

interface Applied {
  title: string;
  variable: BrewVariable;
  next: BrewPlan;
  note?: string;
}

// The other way round from what a change is meant to fix: going finer fixes
// sour, so a setting that already tasted bitter or drying is too far.
function tooFar(brew: FeedbackBrew, finer: boolean): string | null {
  if (hasFlag(brew, 'sour_and_bitter')) return null; // says nothing about the grind
  const drying = hasFlag(brew, 'drying');
  if (finer) return brew.taste.extraction > 0 ? 'bitter' : drying ? 'drying' : null;
  return brew.taste.extraction < 0 && !drying ? 'sour' : null;
}

function changeGrind(steps: number, brews: FeedbackBrew[], keep: BrewPlan, bag: BrewBag, rules: Rules): Applied | string {
  const { dial } = rules.gear.grinder;
  const { min_change_steps } = rules.fil.grind_step_defaults.halfway;
  const from = keep.grind_setting;
  const finer = steps < 0;
  const wanted = roundTo(from + dial.step_unit * steps, dial.recommended_resolution);
  let to = Math.min(dial.max, Math.max(finestSetting(bag.chirp_point, rules), wanted));
  if (finer ? to >= from : to <= from) return `The grinder is already as ${finer ? 'fine as is safe' : 'coarse as it goes'}.`;

  // Don't go back and forth: if a setting on the way there already tasted the
  // opposite, the answer is between the two.
  const [nearest] = brews
    .map((b) => ({ at: b.grind_setting, taste: tooFar(b, finer) }))
    .filter((b) => b.taste !== null && (finer ? b.at < from && b.at >= to : b.at > from && b.at <= to))
    .sort((a, b) => Math.abs(a.at - from) - Math.abs(b.at - from));
  if (nearest) {
    to = roundTo((from + nearest.at) / 2, dial.recommended_resolution);
    if (pyRound(Math.abs(to - from) / dial.step_unit, 6) < min_change_steps) {
      return `The grind is already as close as it gets: ${nearest.at.toFixed(2)} tasted ${nearest.taste}.`;
    }
  }
  const moved = pyRound(Math.abs(to - from) / dial.step_unit, 1);
  return {
    title: `Grind ${moved} step${moved === 1 ? '' : 's'} ${finer ? 'finer' : 'coarser'}`,
    variable: 'grind',
    next: { ...keep, grind_setting: to },
    ...(nearest ? { note: `Halfway, because ${nearest.at.toFixed(2)} tasted ${nearest.taste}.` } : {}),
  };
}

// A longer or shorter ratio changes the coffee, not the water (ratio_change).
function changeRatio(delta: number, brew: FeedbackBrew, keep: BrewPlan, rules: Rules): Applied | string {
  const { dose_step_g: step, ratio_limits: [shortest, longest] } = rules.fil.ratio_change;
  const less = delta > 0;
  const limits = { low: ceilTo(keep.water_g / longest, step), high: pyRound(Math.floor(keep.water_g / shortest / step) * step, 2) };
  // From the ratio in the cup, because that is what K tasted. When the coffee
  // was off target by a lot, going back to the target is already the change.
  const wanted = roundTo(keep.water_g / (brew.water_g / brew.dose_g + delta), step);
  const dose = Math.min(limits.high, Math.max(limits.low, less ? Math.min(keep.dose_g, wanted) : Math.max(keep.dose_g, wanted)));
  if (less ? dose >= brew.dose_g : dose <= brew.dose_g) return `This is already as ${less ? 'little' : 'much'} coffee as the recipes in this app use.`;
  return { title: `Use ${less ? 'less' : 'more'} coffee: ${dose} g`, variable: 'dose', next: { ...keep, dose_g: dose } };
}

function changeTemperature(delta: number, keep: BrewPlan, rules: Rules): Applied | string {
  const { floor, ceiling } = rules.fil.water_temp_modifiers_c;
  const from = keep.water_temp_c;
  const to = Math.min(ceiling, Math.max(floor, from + delta));
  const hotter = delta > 0;
  if (hotter ? to <= from : to >= from) return `The water can't go any ${hotter ? 'hotter' : 'cooler'} for this coffee.`;
  return { title: `Use ${hotter ? 'hotter' : 'cooler'} water: ${pyRound(to, 1)} °C`, variable: 'temperature', next: { ...keep, water_temp_c: to } };
}

// Which way to go after the first brew, before there is one. The sizes come from
// the feedback rules themselves.
export function brewMoves(rules: Rules = defaultRules): string[] {
  const change = (id: string) => {
    const rule = rules.fil.feedback_rules.find((r) => r.id === id);
    const action = rule && actionsOf(rule, rules)[0];
    if (action?.kind !== 'grind') throw new Error(`Filter feedback rule "${id}" should start with a grind change`);
    return `grind ${Math.abs(action.steps)} steps ${action.steps < 0 ? 'finer' : 'coarser'}`;
  };
  return [`${SPEED.fast} and sour: ${change('fast_sour')}.`, `${SPEED.slow} and bitter: ${change('slow_bitter')}.`];
}

// --- The replay ------------------------------------------------------------------

const FIELD: Record<BrewVariable, keyof BrewPlan> = { grind: 'grind_setting', dose: 'dose_g', temperature: 'water_temp_c' };

// Did K follow the last suggestion? Yes if this brew landed nearer the suggested
// value than the old one. Pouring differently changes no setting, so it counts
// as done.
function wasApplied(last: BrewSuggestion, before: FeedbackBrew, brew: FeedbackBrew): boolean {
  if (last.variable === null) return true;
  const field = FIELD[last.variable];
  return Math.abs(brew[field] - last.next[field]) < Math.abs(brew[field] - before[field]);
}

// The suggestion after each brew of one bag, oldest brew first.
export function replayBrews(brews: FeedbackBrew[], bag: BrewBag, rules: Rules = defaultRules): BrewSuggestion[] {
  const { fil } = rules;
  const ordered = [...fil.feedback_rules].sort((a, b) => a.order - b.order);
  const target = totalTimeRange(bag.recipe_id, rules);
  const out: BrewSuggestion[] = [];
  let step = 0; // which of the rule's actions the last suggestion used
  let lastKept: BrewPlan | undefined; // what the last suggestion started from

  brews.forEach((brew, i) => {
    const soFar = brews.slice(0, i + 1); // a suggestion only knows the brews before it
    const last = out[i - 1];
    const before = brews[i - 1];
    const applied = last !== undefined && wasApplied(last, before, brew);

    // Grind and temperature carry over as K used them. Coffee and water carry
    // over as planned, because small misses on the scale aren't decisions. A
    // coffee change K skipped is taken out again, or the next suggestion would
    // change two things at once.
    const skippedDose = last?.variable === 'dose' && !applied && lastKept;
    const keep: BrewPlan = {
      dose_g: skippedDose ? skippedDose.dose_g : brew.plan.dose_g,
      water_g: brew.plan.water_g,
      water_temp_c: brew.water_temp_c,
      grind_setting: brew.grind_setting,
    };
    lastKept = keep;

    const suggestion: BrewSuggestion = {
      rule_id: 'no_match',
      tag: fil.feedback_rules_tag,
      kind: 'none',
      title: 'Keep this recipe and log another brew',
      reason: reasonFor(brew),
      explain: 'No rule covers this combination yet. The app keeps the brew, and your next one says more.',
      variable: null,
      technique: [],
      note: null,
      balanced: false,
      hold: keep,
      next: keep,
    };
    out.push(suggestion);
    const rule = ordered.find((r) => matches(r, brew, before, bag));
    if (!rule) return;
    suggestion.explain = rule.explain;
    if (rule.tag) suggestion.tag = rule.tag;
    const actions = actionsOf(rule, rules);
    // next_if_still: move on only if the last suggestion was tried and the same
    // rule still applies.
    step = last?.rule_id === rule.id ? (step + (applied ? 1 : 0)) % actions.length : 0;
    suggestion.rule_id = rule.id;

    const notes: string[] = [];
    // Try the rule's current action. If it can't be done, go to its next one.
    for (let tries = 0; tries < actions.length; tries++, step = (step + 1) % actions.length) {
      const action = actions[step];
      if (action.kind === 'dialed') {
        Object.assign(suggestion, { kind: 'dialed', title: 'Dialed in', balanced: true, next: { ...keep, dose_g: brew.dose_g, water_g: brew.water_g } });
        break;
      }
      if (action.kind === 'technique') {
        const t = fil.techniques[action.name];
        Object.assign(suggestion, { kind: 'technique', title: t.title, technique: t.steps, tag: t.tag });
        break;
      }
      let result: Applied | string;
      if (action.kind === 'grind') {
        const { large } = action;
        const off = target && brew.total_time_s !== null ? (large?.miss === 'short' ? target[0] - brew.total_time_s : brew.total_time_s - target[1]) : 0;
        result = changeGrind(large && off > large.over_s ? large.steps : action.steps, soFar, keep, bag, rules);
      } else if (action.kind === 'revert') {
        result = changeGrind((before.grind_setting - brew.grind_setting) / rules.gear.grinder.dial.step_unit, soFar, keep, bag, rules);
      } else if (action.kind === 'ratio') result = changeRatio(action.delta, brew, keep, rules);
      else result = changeTemperature(action.delta, keep, rules);

      if (typeof result === 'string') {
        notes.push(result);
        continue;
      }
      const { note, ...change } = result;
      Object.assign(suggestion, { kind: 'change', ...change });
      if (note) notes.push(note);
      break;
    }
    if (typeof rule.then.note === 'string') notes.push(rule.then.note);
    if (notes.length > 0) suggestion.note = notes.join(' ');
  });
  return out;
}
