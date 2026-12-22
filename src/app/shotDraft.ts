// The shot being pulled, from Pull shot until it is saved. It is kept on the
// phone, so closing the app or leaving the screen loses neither the recipe, the
// time nor the answers.
import { UNDO_MS } from '../config';
import { pyRound, type DrinkType, type FeedMethod, type FlushLevel, type Recommendation, type ShotPlan, type Taste, type TasteFlag } from '../engine';
import type { Bag, Settings, Shot } from '../storage/types';
import { readStored, writeStored } from './data';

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

export interface ShotDraft {
  bag_id: string;
  drink: DrinkType;
  plan: ShotPlan;
  grind_setting?: number; // what K set the dial to, when it isn't the recipe's
  yield_range_g: [number, number];
  time_window_s: [number, number];
  recommendation: Recommendation;
  lever_up_at: number | null; // when the timer started, in milliseconds
  time_s: number | null;
  first_drip_s: number | null;
  answers?: ShotAnswers; // once the form has been opened
}

// The shot K cancelled last, for the Undo button on Today.
let dropped: { draft: ShotDraft; at: number } | null = null;

export function saveDraft(draft: ShotDraft | null): void {
  if (draft) dropped = null;
  writeStored('shot-draft', draft);
}

export function dropDraft(draft: ShotDraft): void {
  saveDraft(null);
  dropped = { draft, at: Date.now() };
}

export const droppedDraft = (): ShotDraft | null => (dropped && Date.now() - dropped.at < UNDO_MS ? dropped.draft : null);

// Null as well when the bag is gone, which an import can cause.
export function readDraft(bags: Bag[]): ShotDraft | null {
  const draft = readStored<ShotDraft>('shot-draft');
  return draft && bags.some((b) => b.id === draft.bag_id) ? draft : null;
}

// The timer. It compares two times instead of counting ticks, so it stays right
// even if the phone pauses the page.
export const secondsSince = (start: number, now: number) => pyRound(Math.max(0, now - start) / 1000, 1);
export const startShot = (d: ShotDraft, now: number): ShotDraft => ({ ...d, lever_up_at: now, first_drip_s: null, time_s: null, answers: undefined });
export const markDrip = (d: ShotDraft, now: number): ShotDraft => ({ ...d, first_drip_s: secondsSince(d.lever_up_at!, now) });
export const stopShot = (d: ShotDraft, now: number): ShotDraft => ({ ...d, time_s: secondsSince(d.lever_up_at!, now) });
export const resetTimer = (d: ShotDraft): ShotDraft => ({ ...d, lever_up_at: null, first_drip_s: null, time_s: null, answers: undefined });
export const isTiming = (d: ShotDraft) => d.lever_up_at !== null && d.time_s === null;

// Stopped by mistake: the clock runs on from the same start. What K typed stays,
// except the two times, which come from the timer again.
export const keepTiming = (d: ShotDraft): ShotDraft => ({ ...d, time_s: null, answers: d.answers && { ...d.answers, time_s: '', first_drip_s: '' } });

const text = (n: number | null | undefined) => (n == null ? '' : String(n));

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

// A new shot: what the recipe said and the timer measured. The yield and the
// taste stay empty, because only K knows them.
export function answersFromDraft(d: ShotDraft, settings: Pick<Settings, 'feed_method' | 'espresso_rpm'>): ShotAnswers {
  if (d.answers) return { ...d.answers, time_s: d.answers.time_s || text(d.time_s), first_drip_s: d.answers.first_drip_s || text(d.first_drip_s) };
  const { plan } = d;
  return {
    yield_g: '', time_s: text(d.time_s), first_drip_s: text(d.first_drip_s), dose_g: text(plan.dose_g),
    grind_setting: text(d.grind_setting ?? plan.grind_setting), grind_rpm: text(settings.espresso_rpm), notes: '',
    tca_preset: plan.tca_preset, flush_level: plan.flush_level, feed_method: settings.feed_method, drink: d.drink,
    choked: false, extraction: null, strength: null, flags: [], cues: [], tasted_in: tastedInFor(d.drink), clock: 'lever_up',
  };
}

// Is there anything here K would miss? Opening the form alone doesn't count.
export function isUnsaved(d: ShotDraft | null): d is ShotDraft {
  if (!d) return false;
  const a = d.answers;
  return d.lever_up_at !== null || d.time_s !== null
    || (a !== undefined && (a.choked || a.extraction !== null || a.strength !== null || a.flags.length > 0 || a.cues.length > 0 || [a.yield_g, a.time_s, a.first_drip_s, a.notes].some((v) => v.trim() !== '')));
}
