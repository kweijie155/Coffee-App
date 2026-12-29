// The shot being pulled, from Pull shot until it is saved.
import { TIMER_STOP_GUARD_MS } from '../config';
import { defaultRules, type DrinkType, type FeedMethod, type FlushLevel, type Recommendation, type ShotPlan, type Taste, type TasteFlag } from '../engine';
import { basketRating, beanState } from '../storage/bags';
import type { Bag, Settings, Shot } from '../storage/types';
import { draftStore, isEdited, secondsSince } from './draft';
import { isAbove, readNumber } from './numbers';

export type Cue = 'spurts' | 'uneven_side' | 'channeling_seen';
export type TastedIn = NonNullable<Taste['tasted_in']>;

// What the shot form holds. Numbers stay as typed until the shot is saved.
export interface ShotAnswers {
  yield_g: string;
  time_s: string;
  first_drip_s: string;
  dose_g: string;
  grind_setting: string;
  grind_rpm: string;
  notes: string;
  tca_preset: number;
  flush_level: FlushLevel;
  feed_method: FeedMethod;
  drink: DrinkType;
  choked: boolean;
  extraction: number | null;
  strength: number | null;
  flags: TasteFlag[];
  cues: Cue[];
  tasted_in: TastedIn;
  clock: 'lever_up' | 'first_drip';
}

// What the form doesn't ask: the basket, the puck screen and the beans.
type ShotGear = Pick<Shot, 'puck_prep' | 'basket_rated_g' | 'basket_id' | 'bean_state' | 'frozen' | 'storage_temp_c' | 'open_date'>;
export const shotGear = (bag: Bag, s: Settings): ShotGear => ({ puck_prep: s.puck_screen ? ['puck_screen'] : [], basket_rated_g: basketRating(s), basket_id: s.basket_id, ...beanState(bag, s) });

export interface ShotDraft {
  bag_id: string;
  drink: DrinkType;
  recipe_id?: string; // a recipe from elsewhere
  plan: ShotPlan;
  grind_setting?: number; // what K set the dial to, when it isn't the recipe's
  yield_range_g: [number, number];
  time_window_s: [number, number];
  recommendation: Recommendation;
  lever_up_at: number | null; // when the timer started, in milliseconds
  by_ear?: true; // and the sound of the pump started it, not a tap
  time_s: number | null;
  first_drip_s: number | null;
  answers?: ShotAnswers; // once the form has been opened
  typed_at?: number; // when K chose to type the time instead, in milliseconds
  // As it was at Pull shot, because K may change the settings or move the bag
  // before saving. Missing on a draft from before this was kept.
  gear?: ShotGear;
}

export const { save: saveDraft, drop: dropDraft, dropped: droppedDraft, read: readDraft } = draftStore<ShotDraft>('shot-draft', (d) => Boolean(d.plan && d.recommendation?.espresso && d.time_window_s));

// Pull shot: the recipe as it is now, and the gear and the beans as they are now.
type ShotRecipe = Pick<ShotDraft, 'drink' | 'recipe_id' | 'plan' | 'grind_setting' | 'yield_range_g' | 'time_window_s' | 'recommendation'>;
export const newShotDraft = (bag: Bag, s: Settings, recipe: ShotRecipe): ShotDraft => ({
  bag_id: bag.id, ...recipe, lever_up_at: null, time_s: null, first_drip_s: null, gear: shotGear(bag, s),
});

const text = (n: number | null | undefined) => (n == null ? '' : String(n));

// The timer. It writes into answers K has already given only when it measures
// something, so a time K cleared in the form stays cleared.
const measured = (d: ShotDraft, times: Partial<Pick<ShotAnswers, 'time_s' | 'first_drip_s'>>) => d.answers && { ...d.answers, ...times };
export const startShot = (d: ShotDraft, now: number, by_ear?: true): ShotDraft => ({ ...d, lever_up_at: now, by_ear, first_drip_s: null, time_s: null, answers: undefined });
export function markDrip(d: ShotDraft, now: number): ShotDraft {
  const first_drip_s = secondsSince(d.lever_up_at!, now);
  return { ...d, first_drip_s, answers: measured(d, { first_drip_s: text(first_drip_s) }) };
}
export function stopShot(d: ShotDraft, now: number): ShotDraft {
  const time_s = secondsSince(d.lever_up_at!, now);
  return { ...d, time_s, answers: measured(d, { time_s: text(time_s) }) };
}
export const resetTimer = (d: ShotDraft): ShotDraft => ({ ...d, lever_up_at: null, by_ear: undefined, first_drip_s: null, time_s: null, answers: undefined });
// The pump started or stopped (src/app/pump.ts). It also runs for a flush, and when the
// boiler fills up. So a run that is too short for a shot to learn from doesn't count,
// unless K tapped for it.
export function hearPump(d: ShotDraft, what: 'on' | 'off', at: number): { next: 'timing' | 'form' | 'ready'; draft: ShotDraft; ran_s: number } | null {
  if (what === 'on') return d.lever_up_at === null ? { next: 'timing', draft: startShot(d, at, true), ran_s: 0 } : null;
  if (d.lever_up_at === null) return null;
  const ran_s = secondsSince(d.lever_up_at, at);
  if (d.by_ear && ran_s < defaultRules.esp.guardrails.no_sensitivity_update_if_time_s_outside[0]) return { next: 'ready', draft: resetTimer(d), ran_s };
  return ran_s * 1000 < TIMER_STOP_GUARD_MS ? null : { next: 'form', draft: stopShot(d, at), ran_s };
}
// No timer: K types the time of a shot just pulled. The timer screen may have been
// open since yesterday, so the shot is dated from now.
export const typeShot = (d: ShotDraft, now: number): ShotDraft => ({ ...resetTimer(d), typed_at: now });
export const isTiming = (d: ShotDraft) => d.lever_up_at !== null && d.time_s === null;

// Stopped by mistake: the clock runs on from the same start. What K typed stays,
// and so does the first drip as the form has it. Cleared there, it can be tapped again.
export function keepTiming(d: ShotDraft): ShotDraft {
  const typed = d.answers && readNumber(d.answers.first_drip_s);
  return { ...d, time_s: null, first_drip_s: typed === undefined ? d.first_drip_s : isAbove(typed, 0) ? typed : null };
}

export const tastedInFor = (drink: DrinkType): TastedIn => (drink === 'straight' ? 'straight' : drink.startsWith('iced') ? 'iced' : 'milk');

export function answersFromShot(shot: Shot): ShotAnswers {
  return {
    yield_g: text(shot.yield_g), time_s: text(shot.time_s), first_drip_s: text(shot.first_drip_s), dose_g: text(shot.dose_g),
    grind_setting: text(shot.grind_setting), grind_rpm: text(shot.grind_rpm), notes: shot.notes ?? '',
    tca_preset: shot.tca_preset, flush_level: shot.flush_level, feed_method: shot.feed_method, drink: shot.drink_type,
    choked: shot.taste === null, extraction: shot.taste?.extraction ?? null, strength: shot.taste?.strength ?? null, flags: shot.taste?.flags ?? [],
    cues: (['spurts', 'uneven_side', 'channeling_seen'] as const).filter((c) => shot[c]),
    tasted_in: shot.taste?.tasted_in ?? tastedInFor(shot.drink_type), clock: shot.timer_source === 'first_drip' ? 'first_drip' : 'lever_up',
  };
}

// What the form opens with: what the recipe said and the timer measured. The
// yield and the taste stay empty, because only K knows them.
function firstAnswers(d: ShotDraft): ShotAnswers {
  const { plan, recommendation: { espresso } } = d;
  return {
    yield_g: '', time_s: text(d.time_s), first_drip_s: text(d.first_drip_s), dose_g: text(plan.dose_g),
    grind_setting: text(d.grind_setting ?? plan.grind_setting), grind_rpm: text(espresso.grind_rpm), notes: '',
    tca_preset: plan.tca_preset, flush_level: plan.flush_level, feed_method: espresso.feed_method, drink: d.drink,
    choked: false, extraction: null, strength: null, flags: [], cues: [], tasted_in: tastedInFor(d.drink), clock: 'lever_up',
  };
}

// And after that, exactly what K left there, empty fields too.
export const answersFromDraft = (d: ShotDraft): ShotAnswers => ({ ...firstAnswers(d), ...d.answers });

// Is there anything here K would miss? Opening the form alone doesn't count.
export const isUnsaved = (d: ShotDraft | null): d is ShotDraft => d !== null && (d.lever_up_at !== null || d.time_s !== null || isEdited(firstAnswers(d), answersFromDraft(d)));
