// The brew being made, from Start brew until it is saved.
import { pyRound, type BrewPlan, type Drawdown, type Recommendation, type TasteFlag } from '../engine';
import { beanState } from '../storage/bags';
import type { Bag, Brew, Settings } from '../storage/types';
import { draftStore, isEdited } from './draft';
import { readNumber } from './numbers';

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

// What the form doesn't ask: the brewer, the paper and the beans.
type BrewGear = Pick<Brew, 'brewer' | 'filter_paper' | 'bean_state' | 'frozen' | 'storage_temp_c' | 'open_date'>;
export const brewGear = (bag: Bag, s: Settings, brewer: string): BrewGear => ({ brewer, filter_paper: s.filter_paper, ...beanState(bag, s) });

export interface BrewDraft {
  bag_id: string;
  recipe_id: string;
  plan: BrewPlan;
  grind_setting?: number; // what K set the dial to, when it isn't the recipe's
  recommendation: Recommendation;
  started_at: number | null; // the first pour, in milliseconds
  total_time_s: number | null;
  answers?: BrewAnswers; // once the form has been opened
  typed_at?: number; // when K chose to type the time, in milliseconds
  gear?: BrewGear; // as it was at Start brew, like that of a shot
}

export const { save: saveBrewDraft, drop: dropBrewDraft, dropped: droppedBrewDraft, read: readBrewDraft } = draftStore<BrewDraft>('brew-draft', (d) => Boolean(d.plan && d.recommendation?.filter));

// Start brew, like Pull shot.
type BrewRecipe = Pick<BrewDraft, 'recipe_id' | 'plan' | 'grind_setting' | 'recommendation'>;
export const newBrewDraft = (bag: Bag, s: Settings, brewer: string, recipe: BrewRecipe): BrewDraft => ({
  bag_id: bag.id, ...recipe, started_at: null, total_time_s: null, gear: brewGear(bag, s, brewer),
});

const text = (n: number | null | undefined) => (n == null ? '' : String(n));
const timeFields = (s: number | null) => (s === null ? { minutes: '', seconds: '' } : { minutes: text(Math.floor(s / 60)), seconds: text(s % 60) });

// The timer compares two times, like the one for a shot. Whole seconds are plenty
// for something that takes minutes. Stopping it fills in the time, also when the
// form was open before, and a time K then clears stays cleared.
export const startBrew = (d: BrewDraft, now: number): BrewDraft => ({ ...d, started_at: now, total_time_s: null, answers: undefined });
export function stopBrew(d: BrewDraft, now: number): BrewDraft {
  const total_time_s = Math.round((now - d.started_at!) / 1000);
  return { ...d, total_time_s, answers: d.answers && { ...d.answers, ...timeFields(total_time_s) } };
}
export const resetBrew = (d: BrewDraft): BrewDraft => ({ ...d, started_at: null, total_time_s: null, answers: undefined });
export const typeBrew = (d: BrewDraft, now: number): BrewDraft => ({ ...resetBrew(d), typed_at: now });
export const isBrewing = (d: BrewDraft) => d.started_at !== null && d.total_time_s === null;
export const keepBrewing = (d: BrewDraft): BrewDraft => ({ ...d, total_time_s: null });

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

// What the form opens with: what the recipe said and the timer measured. The
// taste stays empty, because only K knows it.
function firstAnswers(d: BrewDraft): BrewAnswers {
  const { plan } = d;
  return {
    ...timeFields(d.total_time_s), drawdown: null, dose_g: text(plan.dose_g), water_g: text(plan.water_g), water_temp_c: text(plan.water_temp_c),
    grind_setting: text(d.grind_setting ?? plan.grind_setting), grind_rpm: text(d.recommendation.filter.grind_rpm), notes: '', extraction: null, strength: null, flags: [],
  };
}

// And after that, exactly what K left there, empty fields too.
export const answersFromBrewDraft = (d: BrewDraft): BrewAnswers => ({ ...firstAnswers(d), ...d.answers });

// Is there anything here K would miss? Opening the form alone doesn't count.
export const isUnsavedBrew = (d: BrewDraft | null): d is BrewDraft => d !== null && (d.started_at !== null || d.total_time_s !== null || isEdited(firstAnswers(d), answersFromBrewDraft(d)));
