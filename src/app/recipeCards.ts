// What the Recipes screen shows for one recipe: what they do, what it becomes on
// K's gear, and why the two differ (07, "Recipes from elsewhere").
import { defaultRules, espressoSource, filterRule, foundGrind, grindWords, onDial, prepareBean, pyRound, type EspressoCard, type FoundRecipe, type PreparedBean, type Recommendation, type Rules } from '../engine';
import { dayOf } from '../lib/dates';
import { ratioText, timeText } from '../parser/recipeText';
import { beanInput } from '../storage/bags';
import type { Bag, Bean } from '../storage/types';
import type { IconName } from '../ui/Icon';
import { brewSteps, type BrewStep } from './brewSteps';
import { isShot } from './collection';
import type { FilterLearning } from './filterLearning';
import { logUsing, recipeFor, type LearningLog } from './learning';
import type { LogEntry } from './log';
import { usingRecipe } from './recipes';
import { dial, FLUSH } from './words';

type Kind = FoundRecipe['kind'];

// --- Theirs and yours -------------------------------------------------------------

export interface Side {
  name: string;
  icon: IconName;
  theirs: string | null; // null when they don't say
  yours: string;
  same: boolean;
}

// Their grinder's V60 range above this one's.
export interface DialView {
  grinder: string;
  theirs: string;
  ends: [string, string]; // of that range
  place: number; // where theirs is in it, 0 to 1
  mine: [number, number];
  theirs_here: number; // the same place on this dial
  own: number; // where the app itself would start
  own_name: string; // with the valve open that isn't the setting of its own recipe
  start: number; // where this one starts
}

// What is drawn above each side: the cup, as full as the ratio makes it (null when
// they don't say), or the brewer, with its valve open or closed.
export type Made = { what: 'espresso'; full: number | null } | { what: 'cone' | 'switch' | 'press'; open: boolean };

export interface RecipeView {
  pictures: { theirs: Made | null; yours: Made };
  rows: Side[];
  why: string[];
  dial: DialView | null;
  method: string | null; // what the app calls its own way of brewing
  pours: 'theirs' | 'own' | null; // null for espresso
  steps: Pick<BrewStep, 'at_s' | 'say'>[];
}

const side = (name: string, icon: IconName, theirs: string | null, yours: string): Side => ({ name, icon, theirs, yours, same: theirs === yours.replace('.0 ', ' ') });
const grams = (g: number | null) => (g === null ? null : `${g} g`);
const degrees = (c: number | null) => (c === null ? null : `${c} °C`);
const steps = (n: number) => `about ${pyRound(Math.abs(n), 1)} ${pyRound(Math.abs(n), 1) === 1 ? 'step' : 'steps'} ${n < 0 ? 'finer' : 'coarser'}`;
const PRESSURE = /pre-?\s?infus|\bprofil|flow control|\bramp|\bdeclin/i;
const SHORT = 14; // letters of a grinder setting that fit beside its scale
const BARE = { why: [], dial: null, method: null, pours: null, steps: [] };
const REST = 'What they don\'t say comes from the app\'s own recipe.';

// A cup that is full with the longest ratio of all roast levels. null: they don't say.
export function cupOf(ratio: number | null, rules: Rules = defaultRules): Made {
  const longest = Math.max(...Object.values(rules.esp.roast_baselines).map((b) => b.ratio_range[1]));
  return { what: 'espresso', full: ratio === null ? null : pyRound(Math.min(1, ratio / longest), 2) };
}

// What a shot or a brew was made in.
export const madeIn = (e: LogEntry, rules: Rules = defaultRules): Made =>
  isShot(e) ? cupOf(e.yield_g / e.dose_g, rules) : { what: 'switch', open: !rules.fil.recipes.find((r) => r.id === e.recipe_id)?.steps?.some((s) => s.valve) };

function espressoView(recipe: FoundRecipe | null, e: EspressoCard, rules: Rules): RecipeView {
  const rows: Side[] = [
    side('Dose', 'basket', grams(recipe?.dose_g ?? null), `${e.dose_g.toFixed(1)} g`),
    side('Yield', 'espresso', recipe && (grams(recipe.out_g) ?? ratioText(recipe)), `${e.yield_g} g`),
    side('Time', 'stopwatch', recipe && timeText(recipe), `${e.time_window_s.join('-')} s`),
    side('Temperature', 'thermometer', degrees(recipe?.temp_c ?? null), `Preset ${e.tca_preset}`),
    side('Grinder', 'grinder', recipe && ([recipe.grinder, recipe.grind].filter(Boolean).join(', ') || null), dial(e.grind_setting)),
  ];
  const { esp, gear } = rules;
  const yours = cupOf(e.yield_g / e.dose_g, rules);
  if (!recipe) return { ...BARE, rows, pictures: { theirs: null, yours } };

  const { ratio, window_shift_s: shift, grind_steps } = espressoSource(recipe, rules);
  const said = recipe.ratio ?? (recipe.dose_g && recipe.out_g ? recipe.out_g / recipe.dose_g : null);
  const kept = said !== null && ratio === pyRound(said, 2);
  const as = (r: number) => `1:${pyRound(r, 1)}`;
  const why: string[] = [];
  if (recipe.dose_g !== null && recipe.dose_g !== e.dose_g) why.push(`${recipe.dose_g} g doesn't fit your basket, so you use ${e.dose_g} g${kept ? ` at the same ratio, ${as(ratio!)}` : ''}.`);
  if (said !== null && !kept) why.push(`Their ratio, ${as(said)}, is outside what the app works with, so yours is ${as(ratio!)}.`);
  if (recipe.time_s && recipe.from_first_drip) why.push(`They count from the first drip and you start the clock at the lever, so the app adds ${esp.sensitivity_model.first_drip_default_s} s.`);
  if (shift !== 0) {
    const most = Math.abs(shift) === esp.learning.window_centre.max_shift_s;
    why.push(`Their shot runs ${most ? '' : `${Math.abs(shift)} s `}${shift > 0 ? 'longer' : 'shorter'} than usual for this yield. Your time moves ${most ? `by ${Math.abs(shift)} s, the most the app allows` : 'along'}, and you grind ${steps(grind_steps)}.`);
  }
  if (recipe.temp_c !== null) why.push(`Preset ${e.tca_preset} with a ${FLUSH[e.flush_level].toLowerCase()} flush comes closest to ${recipe.temp_c} °C.`);
  if (recipe.grinder || recipe.grind) why.push('Their grinder setting isn\'t converted. In espresso one click can change a shot, so you start from your own grind.');
  const bar = gear.machine.brew_pressure_bar.value;
  const words = [recipe.notes, recipe.why, ...recipe.steps.map((s) => s.say)].join(' ');
  if (PRESSURE.test(words) || [...words.matchAll(/(\d+(?:\.\d+)?)\s*bars?\b/gi)].some(([, n]) => Number(n) !== bar)) {
    why.push(`They change the pressure during the shot. Your machine stays at about ${bar} bar and can't copy that.`);
  }
  if (rows.slice(1, 4).some((r) => r.theirs === null)) why.push(REST);
  return { ...BARE, rows, why, pictures: { theirs: cupOf(said, rules), yours } };
}

function filterView(recipe: FoundRecipe | null, { filter: f }: Recommendation, { again }: FilterLearning, bean: PreparedBean, rules: Rules): RecipeView {
  const rule = rules.fil.recipes.find((r) => r.id === f.recipe_id)!;
  const open = !rule.steps?.some((s) => s.valve);
  const rows: Side[] = [
    side('Coffee', 'bean', grams(recipe?.dose_g ?? null), grams(f.dose_g) ?? '-'),
    side('Water', 'drop', recipe && (grams(recipe.out_g) ?? ratioText(recipe)), grams(f.water_g) ?? '-'),
    side('Temperature', 'thermometer', degrees(recipe?.temp_c ?? null), `${f.water_temp_c} °C`),
    side('Time', 'stopwatch', recipe && timeText(recipe), f.target_total ?? '-'),
    side('Brewer', 'filter', recipe?.gear || null, open ? 'Switch, valve open' : 'Switch'),
    side('Grinder', 'grinder', recipe && ([recipe.grinder, recipe.grind].filter(Boolean).join(', ') || null), dial(f.grind_setting)),
  ];
  const steps = brewSteps(f.recipe_id, {}, rules);
  const yours: Made = { what: 'switch', open };
  if (!recipe) return { ...BARE, rows, steps, method: rule.name, pictures: { theirs: null, yours } };

  const { kind, method, asked_g: asked, on_dial } = rule.found!;
  const pours = method === 'theirs' ? 'theirs' : 'own';
  const why: string[] = [];
  if (again) why.push(`You've brewed this one before, so it starts from your balanced brew of ${dayOf(again.brew.timestamp)}.`);
  if (kind === 'other') why.push(`Your Switch can't brew the ${recipe.gear} way, so you get the ratio and the temperature with the app's own pours.`);
  if (kind === 'cone') why.push('Your Switch brews this like a V60, with the valve open the whole time.');
  if (kind === 'switch' && pours === 'theirs' && rule.water_g! >= asked) why.push('Made for your brewer, so the pours stay as they are.');
  if (kind !== 'other' && pours === 'own') why.push('They don\'t give all the pours, so you get the app\'s own.');
  if (rule.water_g! < asked) why.push(`${asked} g ${kind === 'cone' ? 'is more than fits in the brewer' : 'doesn\'t fit behind the closed valve'}, so everything is scaled down to ${rule.water_g} g.`);

  let view: DialView | null = null;
  const at = onDial(recipe.grinder, recipe.grind, rules);
  if (!again && at && on_dial !== null) {
    const { own, theirs } = foundGrind(bean, recipe.id, f.anchor_setting, rules)!;
    const { default_anchors, published_settings } = rules.gear.grinder;
    // K's own anchor moves the whole range along.
    const [low, high] = published_settings.v60_chart.range.map((x) => pyRound(x + f.anchor_setting - default_anchors.filter_anchor, 2));
    view = { grinder: at.grinder, theirs: recipe.grind.length <= SHORT ? recipe.grind : [at.theirs, at.unit].filter(Boolean).join(' '), ends: at.ends, place: at.place, mine: [low, high], theirs_here: theirs, own, own_name: kind === 'cone' ? 'The app\'s V60' : 'The app\'s own', start: f.grind_setting };
    const [there, rough] = at.grinder === rules.gear.grinder.name ? ['They use the same grinder as you', 'No two are set up quite alike'] : [`A size chart puts their setting at ${dial(theirs)} on your dial`, 'The chart is rough'];
    why.push(`${there}, and ${kind === 'cone' ? 'for a V60 ' : ''}the app itself would start at ${dial(own)}. ${rough}, so you start halfway, at ${dial(f.grind_setting)}.`);
  } else if (!again && (recipe.grinder || recipe.grind)) {
    const word = kind !== 'other' && !/\d/.test(recipe.grind) && grindWords(recipe.grind, rules);
    why.push(word ? `"${recipe.grind}" is a word, not a setting, so the app picks the number.` : `Their grinder setting ${kind === 'other' ? 'is for another brewer' : 'can\'t be converted'}, so you start from the app's own grind.`);
  }
  if (rows.some((r) => r.theirs === null && r.name !== 'Brewer')) why.push(REST);
  const theirs: Made = { what: kind === 'other' ? 'press' : kind, open: kind === 'cone' };
  return { ...BARE, rows, why, dial: view, pours, steps, pictures: { theirs, yours } };
}

// recipe: null for the app's own. It is worked out as if the coffee used it, so K
// can compare before choosing.
export function sideBySide(recipe: FoundRecipe | null, log: LearningLog, bag: Bag, bean: Bean, now: Date, kind: Kind = recipe?.kind ?? 'espresso'): RecipeView {
  const using = usingRecipe(bean, kind, recipe?.id ?? null);
  const l = logUsing(log, using);
  const { rec, filter } = recipeFor(l, bag, using, now);
  if (kind === 'espresso') return espressoView(recipe, rec.espresso, l.rules);
  return filterView(recipe, rec, filter, prepareBean(beanInput(using, bag, l.data.settings, now), l.rules), l.rules);
}
