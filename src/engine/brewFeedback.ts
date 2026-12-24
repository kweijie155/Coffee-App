// What to change after a filter brew (07, step 4). It works like feedback.ts:
// the ordered rules in filter_rules.json decide, this file only reads their
// conditions and actions, and it throws on one it doesn't know. Nothing here is
// stored. The app replays a bag's brews from the first one, so editing or
// deleting a brew corrects every later suggestion.
import { finestSetting } from './espresso';
import type { Taste, TasteFlag } from './feedback';
import { ceilTo, pyRound, roundTo } from './round';
import { defaultRules, type FeedbackRule, type Rules } from './rules';
import { mmss } from './window';

export const DRAWDOWNS = ['fast', 'normal', 'slow', 'stalled'] as const;
export type Drawdown = (typeof DRAWDOWNS)[number];

export interface BrewSettings {
  dose_g: number;
  water_g: number;
  water_temp_c: number;
  grind_setting: number;
}

// What a brew aims for. The last two are only there when they differ from the
// recipe.
export interface BrewPlan extends BrewSettings {
  steep_s?: number; // when the valve opens
  technique?: string; // a way of brewing that stays, by its name in filter_rules.json
}

export interface FeedbackBrew extends BrewSettings {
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

export type BrewVariable = 'grind' | 'dose' | 'temperature' | 'steep';

export interface BrewSuggestion {
  rule_id: string; // 'no_match' when no rule covers the brew
  tag: string;
  kind: 'change' | 'technique' | 'dialed' | 'none';
  title: string; // the one thing to do, e.g. "Grind 5 steps finer"
  reason: string; // what happened, e.g. "Drained fast and tasted sour."
  explain: string; // why, from the JSON
  variable: BrewVariable | null;
  technique: string[]; // how to pour, when the rule asks for it
  note: string | null;
  balanced: boolean;
  hold: BrewPlan; // the settings without this change
  next: BrewPlan;
}

// --- Time --------------------------------------------------------------------

type Steep = Pick<BrewPlan, 'steep_s'>;

const stepsOf = (recipeId: string, rules: Rules) => rules.fil.recipes.find((r) => r.id === recipeId)?.steps ?? [];

// When the closed valve opens: at the recipe's own time, unless the plan says
// otherwise. Null for a recipe whose valve is never closed.
export function valveOpensAt(recipeId: string, plan: Steep = {}, rules: Rules = defaultRules): number | null {
  const steps = stepsOf(recipeId, rules);
  const closed = steps.findIndex((s) => s.valve === 'closed');
  return plan.steep_s ?? steps.find((s, i) => closed >= 0 && i > closed && s.valve === 'open')?.at_s ?? null;
}

// "3:15-4:15" as [195, 255], or null for a recipe without a total time. A longer
// steep moves it along.
export function totalTimeRange(recipeId: string, plan: Steep = {}, rules: Rules = defaultRules): [number, number] | null {
  const text = rules.fil.recipes.find((r) => r.id === recipeId)?.target_total;
  if (!text) return null;
  const later = (valveOpensAt(recipeId, plan, rules) ?? 0) - (valveOpensAt(recipeId, {}, rules) ?? 0);
  const ends = text.split('-').map((t) => {
    const [minutes, seconds] = t.split(':').map(Number);
    return minutes * 60 + seconds + later;
  });
  return [ends[0], ends.at(-1)!];
}

// A first guess of the drawdown from the total time (drawdown_from_time).
export function drawdownFromTime(seconds: number | null, recipeId: string, plan: Steep = {}, rules: Rules = defaultRules): Drawdown | null {
  const target = totalTimeRange(recipeId, plan, rules);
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
  | { kind: 'steep'; delta: number }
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
    if (what === 'steep_s') return { kind: 'steep', delta: amount };
    if (what === 'ratio') return { kind: 'ratio', delta: amount };
  }
  throw new Error(`Filter feedback step "${text}" is not one the app knows`);
}

const KNOWN_THEN = ['grind_steps', 'if_total_time_short_by_s_gt', 'if_total_time_long_by_s_gt', 'then_grind_steps', 'temp_c', 'ratio', 'technique', 'save', 'next_if_still', 'note'];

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
  if (typeof t.temp_c === 'number') actions.push({ kind: 'temperature', delta: t.temp_c });
  if (typeof t.ratio === 'number') actions.push({ kind: 'ratio', delta: t.ratio });
  if (typeof t.technique === 'string') actions.push(technique(t.technique, rules));
  if (t.save === 'dialed_recipe') actions.push({ kind: 'dialed' });
  if (t.next_if_still !== undefined) actions.push(...[t.next_if_still].flat().map((x) => parseStep(String(x), rules)));
  if (actions.length === 0) throw new Error(`Filter feedback rule "${rule.id}" has no action`);
  return actions;
}

const hasFlag = (brew: Pick<FeedbackBrew, 'taste'>, flag: string) => brew.taste.flags?.includes(flag as TasteFlag) === true;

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
    if (key === 'flags_none') return !(want as string[]).some((f) => hasFlag(brew, f));
    if (key === 'process_any') return (want as string[]).includes(bag.process ?? '');
    if (key === 'previous_change' && want === 'finer') return before !== undefined && brew.grind_setting < before.grind_setting;
    throw new Error(`Filter feedback rule "${rule.id}" has a condition "${key}" the app doesn't know`);
  });
}

// --- Words ---------------------------------------------------------------------

export const DRAINED: Record<Drawdown, string> = { fast: 'Drained fast', normal: 'Drained normally', slow: 'Drained slowly', stalled: 'Stalled' };

const list = (words: string[]) => (words.length < 3 ? words.join(' and ') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

function reasonFor(brew: FeedbackBrew): string {
  const { extraction, strength, flags = [] } = brew.taste;
  const taste = extraction < 0 ? 'sour' : extraction > 0 ? 'bitter' : 'balanced';
  const more = [strength < 0 && 'weak', strength > 0 && 'intense', ...flags.filter((f) => f !== 'sour_and_bitter')].filter((w) => typeof w === 'string');
  const cup = hasFlag(brew, 'sour_and_bitter') ? 'sour and bitter at once'
    : more.length === 0 ? taste
      : extraction === 0 ? `${taste} but ${list(more)}` : list([taste, ...more]);
  return `${DRAINED[brew.drawdown]} and tasted ${cup}.`;
}

// --- One change ------------------------------------------------------------------

interface Applied {
  title: string;
  variable: BrewVariable;
  next: BrewPlan;
  note?: string;
}

interface Context {
  brews: FeedbackBrew[]; // up to and including the one that needs a suggestion
  keep: BrewPlan; // its recipe, before any change
  bag: BrewBag;
  rules: Rules;
}

// The settings that decide how much comes out of the coffee. Finer, hotter and
// longer all bring out more.
type Axis = Exclude<BrewVariable, 'dose'>;
const MORE: Record<Axis, 1 | -1> = { grind: -1, temperature: 1, steep: 1 };
const AXES = Object.keys(MORE) as Axis[];

const usedOn = (r: BrewSettings, plan: BrewPlan, { bag, rules }: Context): Record<Axis, number> => ({
  grind: r.grind_setting,
  temperature: r.water_temp_c,
  steep: valveOpensAt(bag.recipe_id, plan, rules) ?? 0,
});

// A cup on the wrong side for a change. Going finer, hotter or longer fixes sour,
// so a cup that was already bitter or drying is too far that way.
function tooFar(brew: FeedbackBrew, more: boolean): string | null {
  if (hasFlag(brew, 'sour_and_bitter')) return null; // says nothing about how much came out
  const { extraction } = brew.taste;
  const drying = hasFlag(brew, 'drying');
  if (more) return extraction > 0 ? 'bitter' : drying ? 'drying' : null;
  if (drying || extraction > 0) return null;
  return extraction < 0 ? 'sour' : hasFlag(brew, 'salty') ? 'salty' : null;
}

// Right for how much came out, but off in another way.
function offOtherwise({ taste }: FeedbackBrew): string | null {
  if (taste.extraction !== 0) return null;
  return taste.strength < 0 ? 'weak' : taste.strength > 0 ? 'intense' : hasFlag({ taste }, 'harsh') ? 'harsh' : null;
}

// The closest cup on the way from `from` to `to` that shows how far to go. One
// that tasted the opposite way counts if its other settings say at least as much
// about the new recipe: a cup that was bitter with cooler water would be bitter
// with hotter water too, but not the other way round (halfway in
// filter_rules.json). One that was off otherwise needs the same other settings.
function triedOnTheWay(axis: Axis, from: number, to: number, c: Context): { at: number; taste: string } | undefined {
  const way = Math.sign(to - from);
  const more = way === MORE[axis];
  const now = usedOn(c.keep, c.keep, c);
  const others = AXES.filter((a) => a !== axis);
  return c.brews
    .filter((b) => Math.abs(b.dose_g - c.keep.dose_g) < c.rules.fil.ratio_change.dose_step_g)
    .flatMap((b) => {
      const cup = usedOn(b, b.plan, c);
      const gap = (a: Axis) => (more ? 1 : -1) * MORE[a] * (now[a] - cup[a]);
      const taste = (others.every((a) => gap(a) >= 0) && tooFar(b, more)) || (others.every((a) => gap(a) === 0) && offOtherwise(b));
      return taste ? { at: cup[axis], taste } : [];
    })
    .filter(({ at }) => way * (at - from) > 0 && way * (to - at) >= 0)
    .sort((a, b) => Math.abs(a.at - from) - Math.abs(b.at - from))[0];
}

// Don't go back and forth: with a cup on the way that was too far, the answer is
// between the two. A string says why there is nothing left to change.
function halfway(axis: Axis, from: number, to: number, c: Context): { to: number; note?: string } | string {
  const tried = triedOnTheWay(axis, from, to, c);
  if (!tried) return { to };
  const { dial } = c.rules.gear.grinder;
  const { min_change: min } = c.rules.fil.halfway;
  const scale = {
    grind: { min: min.grind_steps * dial.step_unit, mark: dial.recommended_resolution, name: 'The grind', say: tried.at.toFixed(2) },
    temperature: { min: min.temp_c, mark: min.temp_c, name: 'The water', say: `${tried.at} °C` },
    steep: { min: min.steep_s, mark: min.steep_s, name: 'The steep time', say: `opening the valve at ${mmss(tried.at)}` },
  }[axis];
  const middle = roundTo((from + tried.at) / 2, scale.mark);
  if (pyRound(Math.abs(middle - from), 6) < scale.min || pyRound(middle - tried.at, 6) === 0) return `${scale.name} is already as close as it gets: ${scale.say} tasted ${tried.taste}.`;
  return { to: middle, note: `Halfway, because ${scale.say} tasted ${tried.taste}.` };
}

function grindTitle(steps: number, finer: boolean): string {
  const n = pyRound(steps, 1);
  return `Grind ${n} step${n === 1 ? '' : 's'} ${finer ? 'finer' : 'coarser'}`;
}

function changeGrind(steps: number, c: Context): Applied | string {
  const { dial } = c.rules.gear.grinder;
  const from = c.keep.grind_setting;
  const finer = steps < 0;
  const wanted = Math.min(dial.max, Math.max(finestSetting(c.bag.chirp_point, c.rules), roundTo(from + dial.step_unit * steps, dial.recommended_resolution)));
  if (finer ? wanted >= from : wanted <= from) return `The grinder is already as ${finer ? 'fine as is safe' : 'coarse as it goes'}.`;
  const result = halfway('grind', from, wanted, c);
  if (typeof result === 'string') return result;
  return { title: grindTitle(Math.abs(result.to - from) / dial.step_unit, finer), variable: 'grind', next: { ...c.keep, grind_setting: result.to }, note: result.note };
}

function changeTemperature(delta: number, c: Context): Applied | string {
  const { floor, ceiling } = c.rules.fil.water_temp_modifiers_c;
  const from = c.keep.water_temp_c;
  // A recipe from elsewhere can be below the floor. One step from there, then.
  const wanted = Math.min(ceiling, Math.max(Math.min(floor, from), from + delta));
  const hotter = delta > 0;
  if (hotter ? wanted <= from : wanted >= from) return `The water can't go any ${hotter ? 'hotter' : 'cooler'} for this coffee.`;
  const result = halfway('temperature', from, wanted, c);
  if (typeof result === 'string') return result;
  return { title: `Use ${hotter ? 'hotter' : 'cooler'} water: ${pyRound(result.to, 1)} °C`, variable: 'temperature', next: { ...c.keep, water_temp_c: result.to }, note: result.note };
}

function changeSteep(delta: number, c: Context): Applied | string {
  const from = valveOpensAt(c.bag.recipe_id, c.keep, c.rules);
  if (from === null) return 'This recipe has no valve to keep closed.';
  const longer = delta > 0;
  const wanted = longer ? Math.min(c.rules.fil.steep_change.longest_s, from + delta) : from + delta;
  if (longer && wanted <= from) return 'The valve is already closed for as long as is useful.';
  const result = halfway('steep', from, wanted, c);
  if (typeof result === 'string') return result;
  return { title: `Keep the valve closed ${Math.abs(result.to - from)} seconds ${longer ? 'longer' : 'shorter'}`, variable: 'steep', next: { ...c.keep, steep_s: result.to }, note: result.note };
}

// A longer or shorter ratio changes the coffee, not the water (ratio_change).
function changeRatio(delta: number, { brews, keep, rules }: Context): Applied | string {
  const brew = brews.at(-1)!;
  const { dose_step_g: step, ratio_limits: [shortest, longest] } = rules.fil.ratio_change;
  const less = delta > 0;
  const limits = { low: ceilTo(keep.water_g / longest, step), high: pyRound(Math.floor(keep.water_g / shortest / step) * step, 2) };
  // From the ratio in the cup, because that is what K tasted. When the coffee
  // was off target by a lot, going back to the target is already the change.
  const wanted = roundTo(keep.water_g / (brew.water_g / brew.dose_g + delta), step);
  let dose = Math.min(limits.high, Math.max(limits.low, less ? Math.min(keep.dose_g, wanted) : Math.max(keep.dose_g, wanted)));
  if (less ? dose >= brew.dose_g : dose <= brew.dose_g) return `This is already as ${less ? 'little' : 'much'} coffee as the recipes in this app use.`;

  // Halfway here too, between a dose that was too weak and one that was too strong.
  const off = less ? 'weak' : 'intense';
  const [tried] = brews
    .filter((b) => (less ? b.taste.strength < 0 && b.dose_g < brew.dose_g && b.dose_g >= dose : b.taste.strength > 0 && b.dose_g > brew.dose_g && b.dose_g <= dose))
    .sort((a, b) => Math.abs(a.dose_g - brew.dose_g) - Math.abs(b.dose_g - brew.dose_g));
  if (tried) {
    dose = roundTo((brew.dose_g + tried.dose_g) / 2, step);
    if (pyRound(Math.min(Math.abs(dose - brew.dose_g), Math.abs(dose - tried.dose_g)), 6) < step) return `The coffee is already as close as it gets: ${tried.dose_g} g tasted ${off}.`;
  }
  return { title: `Use ${less ? 'less' : 'more'} coffee: ${dose} g`, variable: 'dose', next: { ...keep, dose_g: dose }, note: tried && `Halfway, because ${tried.dose_g} g tasted ${off}.` };
}

// When a change turned the taste from one side to the other, it went too far.
// Then the next recipe is between the two, whatever a rule would try first.
function backHalfway(last: BrewSuggestion, before: FeedbackBrew, brew: FeedbackBrew, c: Context): Applied | string | null {
  if (last.variable === null || last.variable === 'dose') return null;
  const axis = last.variable;
  const now = usedOn(brew, brew.plan, c)[axis];
  const then = usedOn(before, before.plan, c)[axis];
  const more = Math.sign(then - now) === MORE[axis];
  if (now === then || tooFar(brew, !more) === null || tooFar(before, more) === null) return null;
  const change = { grind: changeGrind, temperature: changeTemperature, steep: changeSteep }[axis];
  return change(axis === 'grind' ? (then - now) / c.rules.gear.grinder.dial.step_unit : then - now, c);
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
  return [`${DRAINED.fast} and sour: ${change('fast_sour')}.`, `${DRAINED.slow} and bitter: ${change('slow_bitter')}.`];
}

// --- The replay ------------------------------------------------------------------

// Did K follow the last suggestion? Yes if this brew landed nearer the suggested
// value than the old one. Pouring differently changes no setting, so it counts
// as done.
function wasApplied(last: BrewSuggestion, before: FeedbackBrew, brew: FeedbackBrew, c: Context): boolean {
  const { variable } = last;
  if (variable === null) return true;
  const value = (r: BrewSettings, plan: BrewPlan) => (variable === 'dose' ? r.dose_g : usedOn(r, plan, c)[variable]);
  const now = value(brew, brew.plan);
  return Math.abs(now - value(last.next, last.next)) < Math.abs(now - value(before, before.plan));
}

// The same recipe, apart from small misses.
function sameRecipe(a: FeedbackBrew, b: FeedbackBrew, { gear, fil }: Rules): boolean {
  return Math.abs(a.grind_setting - b.grind_setting) < gear.grinder.dial.recommended_resolution
    && Math.abs(a.water_temp_c - b.water_temp_c) < fil.halfway.min_change.temp_c
    && Math.abs(a.dose_g - b.dose_g) < fil.small_miss.dose_g
    && Math.abs(a.water_g - b.water_g) < fil.small_miss.water_g
    && a.plan.steep_s === b.plan.steep_s && a.plan.technique === b.plan.technique;
}

// Both sour, both weak, or the same thing wrong with them.
function offAlike({ taste: a }: FeedbackBrew, { taste: b }: FeedbackBrew): boolean {
  return a.extraction * b.extraction > 0 || a.strength * b.strength > 0 || a.flags?.some((f) => b.flags?.includes(f)) === true;
}

// A recipe of this bag that was balanced the last time K made it, and differs
// from this one in a single setting: then that setting goes back
// (back_to_balanced in filter_rules.json).
function backToBalanced(brew: FeedbackBrew, earlier: FeedbackBrew[], suggestions: BrewSuggestion[], c: Context): Applied | null {
  const seen: FeedbackBrew[] = [brew];
  for (let j = earlier.length - 1; j >= 0; j--) {
    const old = earlier[j];
    if (seen.some((b) => sameRecipe(b, old, c.rules))) continue; // only the last verdict on each recipe
    seen.push(old);
    if (!suggestions[j].balanced || old.plan.technique !== c.keep.technique) continue;
    const { next } = suggestions[j];
    const was = usedOn(next, next, c);
    const now = usedOn(c.keep, c.keep, c);
    const changed: BrewVariable[] = [...AXES.filter((a) => was[a] !== now[a]), ...(next.dose_g === c.keep.dose_g ? [] : ['dose' as const])];
    if (changed.length !== 1) continue;
    const [variable] = changed;
    const gap = variable === 'dose' ? next.dose_g - c.keep.dose_g : was[variable] - now[variable];
    const up = gap > 0;
    const { step_unit } = c.rules.gear.grinder.dial;
    const title = {
      grind: () => grindTitle(Math.abs(gap) / step_unit, !up),
      temperature: () => `Use ${up ? 'hotter' : 'cooler'} water: ${next.water_temp_c} °C`,
      steep: () => `Keep the valve closed ${Math.abs(gap)} seconds ${up ? 'longer' : 'shorter'}`,
      dose: () => `Use ${up ? 'more' : 'less'} coffee: ${next.dose_g} g`,
    }[variable]();
    return { title, variable, next };
  }
  return null;
}

// The suggestion after each brew of one bag, oldest brew first.
export function replayBrews(brews: FeedbackBrew[], bag: BrewBag, rules: Rules = defaultRules): BrewSuggestion[] {
  const { fil, tasting } = rules;
  const ordered = [...fil.feedback_rules].sort((a, b) => a.order - b.order);
  const out: BrewSuggestion[] = [];
  let at: { rule: string; step: number } | null = null; // which of a rule's actions the last suggestion used
  let lastKept: BrewPlan | undefined; // what the last suggestion started from

  brews.forEach((brew, i) => {
    const last = out[i - 1];
    const before = brews[i - 1];

    // Grind and temperature carry over as K used them. Coffee and water carry
    // over as planned, because small misses on the scale aren't decisions. A
    // coffee change K skipped is taken out again, or the next suggestion would
    // change two things at once.
    const keep: BrewPlan = { ...brew.plan, water_temp_c: brew.water_temp_c, grind_setting: brew.grind_setting };
    const c: Context = { brews: brews.slice(0, i + 1), keep, bag, rules }; // a suggestion only knows the brews before it
    const applied = last !== undefined && wasApplied(last, before, brew, c);
    if (last?.variable === 'dose' && !applied && lastKept) keep.dose_g = lastKept.dose_g;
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
    const actions = actionsOf(rule, rules);
    // next_if_still: move on only if the last suggestion was tried and the same
    // rule still applies.
    let step: number = at?.rule === rule.id ? (at.step + (applied ? 1 : 0)) % actions.length : 0;
    at = { rule: rule.id, step };
    Object.assign(suggestion, { rule_id: rule.id, explain: rule.explain, tag: rule.tag ?? fil.feedback_rules_tag });
    const notes = (brew.taste.flags ?? []).flatMap((f) => tasting.flag_notes[f]?.text ?? []);
    const finish = () => { suggestion.note = notes.join(' ') || null; };
    const change = ({ note, ...result }: Applied, explain: string) => {
      Object.assign(suggestion, { kind: 'change', explain, ...result });
      if (note) notes.push(note);
      if (typeof rule.then.note === 'string') notes.push(rule.then.note);
    };

    // One cup can be off by chance, so a recipe that tasted balanced gets a
    // second try before a setting changes.
    const { recent_cups, ...repeat } = fil.repeat_before_change;
    const same = brews.slice(0, i).flatMap((b, j) => (sameRecipe(b, brew, rules) ? { b, balanced: out[j].balanced } : []));
    const secondTry = same.some((x) => x.balanced) && !same.slice(-recent_cups).some((x) => offAlike(x.b, brew));

    // Before the rule: go back to a recipe that was right, or half of a change
    // that went too far. The rule's own first action is still to come after that.
    const good = rule.then.save === undefined ? backToBalanced(brew, brews.slice(0, i), out, c) : null;
    const half = applied && rule.then.save === undefined ? backHalfway(last, before, brew, c) : null;
    const back = good ?? (typeof half === 'string' ? null : half);
    if (back) {
      const why = good ? fil.back_to_balanced : fil.halfway;
      change(back, why.explain);
      suggestion.tag = why.tag;
      at = null;
      return finish();
    }

    const cant: string[] = [];
    // Try the rule's current action. If it can't be done, go to its next one.
    for (let tries = 0; tries < actions.length; tries++, step = (step + 1) % actions.length) {
      const action = actions[step];
      const explain = rule.explain_next?.[step - 1] ?? rule.explain;
      at = { rule: rule.id, step };
      if (action.kind === 'dialed') {
        const planned = (used: number, plan: number, miss: number) => (Math.abs(used - plan) < miss ? plan : used);
        const next = { ...keep, dose_g: planned(brew.dose_g, brew.plan.dose_g, fil.small_miss.dose_g), water_g: planned(brew.water_g, brew.plan.water_g, fil.small_miss.water_g) };
        Object.assign(suggestion, { kind: 'dialed', title: 'Dialed in', balanced: true, next });
        return finish();
      }
      if (action.kind === 'technique') {
        const t = fil.techniques[action.name];
        if (t.needs_closed_valve && stepsOf(bag.recipe_id, rules)[0]?.valve !== 'closed') continue;
        // Not when K already brews that way, or was told so for this recipe.
        if (keep.technique === action.name || out.slice(0, i).some((x, j) => x.title === t.title && sameRecipe(brews[j], brew, rules))) continue;
        Object.assign(suggestion, { kind: 'technique', title: t.title, technique: t.steps, tag: t.tag, explain, next: t.stays ? { ...keep, technique: action.name } : keep });
        notes.unshift(...cant);
        return finish();
      }
      const { dial } = rules.gear.grinder;
      let result: Applied | string;
      if (action.kind === 'grind') {
        const { large } = action;
        const target = totalTimeRange(bag.recipe_id, brew.plan, rules);
        const off = target && brew.total_time_s !== null ? (large?.miss === 'short' ? target[0] - brew.total_time_s : brew.total_time_s - target[1]) : 0;
        result = changeGrind(large && off > large.over_s ? large.steps : action.steps, c);
      } else if (action.kind === 'revert') result = changeGrind((before.grind_setting - brew.grind_setting) / dial.step_unit, c);
      else if (action.kind === 'ratio') result = changeRatio(action.delta, c);
      else if (action.kind === 'steep') result = changeSteep(action.delta, c);
      else result = changeTemperature(action.delta, c);

      if (typeof result === 'string') {
        cant.push(result);
        continue;
      }
      if (secondTry) {
        at = null;
        Object.assign(suggestion, { rule_id: 'repeat', title: repeat.title, explain: repeat.explain, tag: repeat.tag });
        return finish();
      }
      notes.push(...cant);
      change(result, explain);
      return finish();
    }
    // Nothing left to change, so say why.
    if (cant.length > 0) suggestion.explain = cant.join(' ');
    finish();
  });
  return out;
}
