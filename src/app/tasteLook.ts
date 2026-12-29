import { defaultRules } from '../engine';

// What the small cup beside the taste questions shows, from what K answered.
// src/ui/TasteCup.tsx draws it.
export interface TasteLook {
  on: 'lemon' | 'chocolate' | 'heart' | null; // what lies on the coffee. The same pictures as on the answers
  much: boolean; // it was far off, so there is more of it
  dark: number; // 0: the weakest answer there is, 1: the strongest
}

const { extraction: SOUR_TO_BITTER, strength: WEAK_TO_STRONG } = defaultRules.tasting;

export function tasteLook(extraction: number | null, strength: number | null): TasteLook {
  const ends = [SOUR_TO_BITTER[0].value, SOUR_TO_BITTER.at(-1)!.value];
  const at = WEAK_TO_STRONG.findIndex((o) => o.value === strength);
  return {
    on: extraction === null ? null : extraction < 0 ? 'lemon' : extraction > 0 ? 'chocolate' : 'heart',
    much: extraction !== null && ends.includes(extraction),
    dark: at < 0 ? 0.5 : at / (WEAK_TO_STRONG.length - 1),
  };
}
