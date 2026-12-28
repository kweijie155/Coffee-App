// What the picture of a coffee shows, worked out from what K entered, so every
// coffee has a face of its own. src/ui/CoffeePicture.tsx draws it.
import type { Process, RoastClass } from '../engine';
import type { BagColour, Bean, BagStatus } from '../storage/types';
import type { BagDraft } from './bagDraft';

export interface BeanLook {
  process: Process | null; // null: not picked yet
  roast: RoastClass | null;
  round: boolean; // robusta, liberica and excelsa are rounder, with a straight seam
  decaf: boolean;
  state: 'frozen' | 'finished' | null;
  tilt: number; // degrees away from how a bean usually lies
  flip: boolean; // the light comes from the other side
  own: BagColour | null; // the colour of K's own bag, from its photo. Else that of the process
}

const FURTHEST = 14; // a bean never lies further than this from the usual

const isRound = (species: string[]) => species.length > 0 && !species.includes('arabica');

// The same number for the same id, every time.
const numberOf = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);

export function beanLook(bean: Pick<Bean, 'id' | 'process_normalised' | 'roast_class_resolved' | 'species' | 'decaf' | 'photo'>, status?: BagStatus): BeanLook {
  const n = numberOf(bean.id);
  return {
    process: bean.process_normalised,
    roast: bean.roast_class_resolved,
    round: isRound(bean.species),
    decaf: bean.decaf,
    state: status === 'frozen' || status === 'finished' ? status : null,
    tilt: (n % (FURTHEST * 2 + 1)) - FURTHEST,
    flip: (n >>> 8) % 2 === 1,
    own: bean.photo?.colour ?? null,
  };
}

// The picture that builds up while K fills in the form.
export const draftLook = (d: Pick<BagDraft, 'process' | 'roast_class' | 'species' | 'decaf'>): BeanLook => ({
  process: d.process || null, roast: d.roast_class || null, round: isRound(d.species), decaf: d.decaf, state: null, tilt: 0, flip: false, own: null,
});
