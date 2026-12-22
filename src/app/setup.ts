// First-run questions (SPEC section 7): which ones are left, and how the taste
// check is scored.
import { basketRating } from '../storage/bags';
import type { Settings, SetupStep, TasteCalibration } from '../storage/types';

export const SETUP_STEPS: SetupStep[] = ['gear', 'basket', 'storage', 'taste'];

// Anything K entered before setup existed counts as answered.
export function setupLeft(s: Settings): SetupStep[] {
  const answered: Record<SetupStep, boolean> = { gear: s.espresso_rpm !== null, basket: basketRating(s) !== null, storage: false, taste: s.taste_calibration !== null };
  return SETUP_STEPS.filter((step) => !s.setup_done.includes(step) && !answered[step]);
}

// The steps done once this one is answered or skipped.
export function doneAfter(s: Settings, step: SetupStep): SetupStep[] {
  const left = setupLeft(s);
  return SETUP_STEPS.filter((other) => other === step || !left.includes(other));
}

// The reference cups (10, exercise B). Swapped means the sour cup was called
// bitter, or the bitter cup sour (tasting.json, reference_cups.swapped_if).
export function scoreCups(answers: TasteCalibration['answers']): Pick<TasteCalibration, 'score' | 'swapped'> {
  const mixedUp = (cup: string, called: string) => answers.some((a) => a.cup === cup && a.called === called);
  return { score: answers.filter((a) => a.cup === a.called).length, swapped: mixedUp('sour', 'bitter') || mixedUp('bitter', 'sour') };
}

// Whole months since the last taste check.
export function monthsSince(iso: string, now: Date): number {
  const then = new Date(iso);
  const months = (now.getFullYear() - then.getFullYear()) * 12 + now.getMonth() - then.getMonth();
  return now.getDate() < then.getDate() ? months - 1 : months;
}
