// The brew being made, from Start brew until it is saved.
import { pyRound, type BrewPlan, type Drawdown, type Recommendation, type TasteFlag } from '../engine';
import type { Brew } from '../storage/types';
import { draftStore } from './draft';
import { isAbove, readNumber } from './numbers';

// What the brew form holds. Numbers stay as typed until the brew is saved.
export interface BrewAnswers {
  minutes: string;
  seconds: string;
  drawdown: Drawdown | null; // null until K picks one; the form shows a guess from the time
  dose_g: string;
  water_g: string;
  water_temp_c: string;
  grind_setting: string;
  grind_rpm: string;
  notes: string;
  extraction: number | null;
  strength: number | null;
  flags: TasteFlag[];
}

export interface BrewDraft {
  bag_id: string;
  recipe_id: string;
  plan: BrewPlan;
  grind_setting?: number; // what K set the dial to, when it isn't the recipe's
  recommendation: Recommendation;
  started_at: number | null; // the first pour, in milliseconds
  total_time_s: number | null;
  answers?: BrewAnswers; // once the form has been opened
}

export const { save: saveBrewDraft, drop: dropBrewDraft, dropped: droppedBrewDraft, read: readBrewDraft } = draftStore<BrewDraft>('brew-draft');

// The timer compares two times, like the one for a shot. Whole seconds are plenty
// for something that takes minutes.
export const startBrew = (d: BrewDraft, now: number): BrewDraft => ({ ...d, started_at: now, total_time_s: null, answers: undefined });
export const stopBrew = (d: BrewDraft, now: number): BrewDraft => ({ ...d, total_time_s: Math.round((now - d.started_at!) / 1000) });
export const resetBrew = (d: BrewDraft): BrewDraft => ({ ...d, started_at: null, total_time_s: null, answers: undefined });
export const isBrewing = (d: BrewDraft) => d.started_at !== null && d.total_time_s === null;
export const keepBrewing = (d: BrewDraft): BrewDraft => ({ ...d, total_time_s: null, answers: d.answers && { ...d.answers, minutes: '', seconds: '' } });

const text = (n: number | null | undefined) => (n == null ? '' : String(n));
const timeFields = (s: number | null) => (s === null ? { minutes: '', seconds: '' } : { minutes: text(Math.floor(s / 60)), seconds: text(s % 60) });

// The two time fields as seconds. Null when both are empty, NaN when one can't be read.
export function totalSeconds({ minutes, seconds }: Pick<BrewAnswers, 'minutes' | 'seconds'>): number | null {
  const [m, s] = [readNumber(minutes), readNumber(seconds)];
  return m === null && s === null ? null : pyRound((m ?? 0) * 60 + (s ?? 0));
}

export function answersFromBrew(b: Brew): BrewAnswers {
  return {
    ...timeFields(b.total_time_s), drawdown: b.drawdown, dose_g: text(b.dose_g), water_g: text(b.water_g), water_temp_c: text(b.water_temp_c),
    grind_setting: text(b.grind_setting), grind_rpm: text(b.grind_rpm), notes: b.notes ?? '', extraction: b.taste.extraction, strength: b.taste.strength, flags: b.taste.flags ?? [],
  };
}

// A new brew: what the recipe said and the timer measured. The taste stays
// empty, because only K knows it.
export function answersFromBrewDraft(d: BrewDraft): BrewAnswers {
  const time = timeFields(d.total_time_s);
  if (d.answers) return d.answers.minutes || d.answers.seconds ? d.answers : { ...d.answers, ...time };
  const { plan } = d;
  return {
    ...time, drawdown: null, dose_g: text(plan.dose_g), water_g: text(plan.water_g), water_temp_c: text(plan.water_temp_c),
    grind_setting: text(d.grind_setting ?? plan.grind_setting), grind_rpm: text(d.recommendation.filter.grind_rpm), notes: '', extraction: null, strength: null, flags: [],
  };
}

// Is there anything here K would miss? Opening the form alone doesn't count.
export function isUnsavedBrew(d: BrewDraft | null): d is BrewDraft {
  if (!d) return false;
  const a = d.answers;
  return d.started_at !== null || d.total_time_s !== null
    || (a !== undefined && (a.drawdown !== null || a.extraction !== null || a.strength !== null || a.flags.length > 0 || a.notes.trim() !== '' || isAbove(totalSeconds(a), 0)));
}
