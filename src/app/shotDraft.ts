// The shot being pulled, from Pull shot until it is saved. It is kept on the
// phone, so closing the app mid-shot doesn't lose the recipe or the time.
import type { DrinkType, Recommendation, ShotPlan } from '../engine';
import type { Bag } from '../storage/types';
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

export const saveDraft = (draft: ShotDraft | null) => writeStored('shot-draft', draft);

// Null as well when the bag is gone, which an import can cause.
export function readDraft(bags: Bag[]): ShotDraft | null {
  const draft = readStored<ShotDraft>('shot-draft');
  return draft && bags.some((b) => b.id === draft.bag_id) ? draft : null;
}
