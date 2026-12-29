// What K sends to somebody: a recipe as plain text. Anybody can read it, and this app
// reads it back when it is pasted under Recipes.
import { defaultRules, stateDegrees, type FlushLevel, type FoundRecipe, type FoundStep, type Recommendation, type Rules } from '../engine';
import type { ReadRecipe } from '../parser/recipe';
import { recipeText } from '../parser/recipeText';
import type { Bean, Roaster } from '../storage/types';
import { brewSteps } from './brewSteps';
import { isShot } from './collection';
import type { LogEntry } from './log';
import { bagTitle, dayCount, dial, FLUSH, PROCESS, ROAST, tasteWords } from './words';

export interface Names { bean: Bean; roasters: Roaster[] }

const NONE: Omit<ReadRecipe, 'kind'> = {
  by: '', url: null, fit: 'this_coffee', why: '', dose_g: null, out_g: null, ratio: null, temp_c: null, time_s: null, from_first_drip: false, gear: '', grinder: '', grind: '', steps: [], notes: '',
};
const plain = (text: string) => text.replace(/\u00a0/g, ' ').replace(/\s*\n\s*/g, ' ').trim();
// Half a second or half a degree is more than anybody can repeat.
const whole = ([from, to]: readonly number[]): [number, number] => [Math.round(from), Math.round(to)];
const degrees = (preset: number, level: FlushLevel, rules: Rules) => Math.round(stateDegrees({ preset, level }, rules));
const minutes = (t: string) => Number(t.split(':')[0]) * 60 + Number(t.split(':')[1]);

// Which coffee it is, above the recipe.
function about({ bean, roasters }: Names): string {
  const kind = [ROAST[bean.roast_class_resolved], PROCESS[bean.process_normalised].toLowerCase(), bean.coffee_name && bean.origin_country].filter(Boolean).join(', ');
  const title = bean.coffee_name || bean.origin_country || bean.roaster_id ? `${bagTitle(bean, roasters)}\n` : '';
  return `${title}${kind}\n\n`;
}

// The app's own steps in the form of a recipe from elsewhere, with the valve where it changes.
function stepsOf(recipeId: string, plan: Parameters<typeof brewSteps>[1], rules: Rules): FoundStep[] {
  let valve: FoundStep['valve'] = 'open';
  return brewSteps(recipeId, plan, rules).map((s) => {
    const turned = s.valve !== valve;
    valve = s.valve;
    return { at_s: s.at_s, to_g: null, say: plain(s.say), valve: turned ? s.valve : null };
  });
}

// machine: what the shot was pulled with, on the machine's own scale.
const machine = (preset: number, level: FlushLevel, { gear }: Rules) => `${gear.machine.name}, preset ${preset}, ${FLUSH[level].toLowerCase()} flush`;
const grind = (setting: number, rpm: number | null | undefined) => `${dial(setting)}${rpm ? ` at ${rpm} RPM` : ''}`;

// A shot or a brew from the log, as it was.
export function shareEntry(entry: LogEntry, names: Names, rules: Rules = defaultRules): string {
  const grinder = rules.gear.grinder.name;
  const why = entry.taste ? `Tasted ${tasteWords(entry.taste).toLowerCase()}, ${dayCount(entry.days_off_roast)} after roasting.` : '';
  const base = { ...NONE, why: plain(why), dose_g: entry.dose_g, grinder, grind: grind(entry.grind_setting, entry.grind_rpm), notes: plain(entry.notes) };
  const recipe: ReadRecipe = isShot(entry)
    ? {
      ...base, kind: 'espresso', gear: machine(entry.tca_preset, entry.flush_level, rules), out_g: entry.yield_g, time_s: whole([entry.time_s, entry.time_s]),
      temp_c: degrees(entry.tca_preset, entry.flush_level, rules), from_first_drip: entry.timer_source === 'first_drip',
    }
    : {
      ...base, kind: 'filter', gear: rules.gear.filter_brewer.name, out_g: entry.water_g, temp_c: entry.water_temp_c,
      time_s: entry.total_time_s === null ? null : whole([entry.total_time_s, entry.total_time_s]), steps: stepsOf(entry.recipe_id, { ...entry.plan, water_g: entry.water_g }, rules),
    };
  return about(names) + recipeText(recipe);
}

// A card on the Recipes screen: what they wrote, or the app's own (null) with its numbers
// for today.
export function shareRecipe(recipe: FoundRecipe | null, kind: FoundRecipe['kind'], { espresso: e, filter: f }: Recommendation, names: Names, rules: Rules = defaultRules): string {
  if (recipe) return (recipe.fit === 'this_coffee' ? about(names) : '') + recipeText(recipe);
  const base = { ...NONE, why: 'A starting point, worked out for this coffee.', grinder: rules.gear.grinder.name };
  const own: ReadRecipe = kind === 'espresso'
    ? {
      ...base, kind, gear: machine(e.tca_preset, e.flush_level, rules), dose_g: e.dose_g, out_g: e.yield_g, temp_c: degrees(e.tca_preset, e.flush_level, rules),
      time_s: whole(e.time_window_s), grind: grind(e.grind_setting, null),
    }
    : {
      ...base, kind, gear: rules.gear.filter_brewer.name, dose_g: f.dose_g, out_g: f.water_g, temp_c: f.water_temp_c, grind: grind(f.grind_setting, null),
      time_s: f.target_total ? [minutes(f.target_total.split('-')[0]), minutes(f.target_total.split('-').at(-1)!)] : null, steps: stepsOf(f.recipe_id, { ...(f.water_g && { water_g: f.water_g }) }, rules),
    };
  return about(names) + recipeText(own);
}
