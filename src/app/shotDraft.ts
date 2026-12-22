// The shot being pulled, from Pull shot until it is saved. It is kept on the
// phone, so closing the app mid-shot doesn't lose the recipe or the time.
import type { DrinkType, Recommendation, ShotPlan } from '../engine';
import { readStored, writeStored } from './data';

export interface ShotDraft {
  bag_id: string;
  drink: DrinkType;
  plan: ShotPlan;
  yield_range_g: [number, number];
  time_window_s: [number, number];
  recommendation: Recommendation;
  lever_up_at: number | null; // when the timer started, in milliseconds
  time_s: number | null;
  first_drip_s: number | null;
}

export const readDraft = () => readStored<ShotDraft>('shot-draft');
export const saveDraft = (draft: ShotDraft | null) => writeStored('shot-draft', draft);
