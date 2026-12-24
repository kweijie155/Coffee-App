// Where everything is in the picture of two grinder scales (src/ui/Scales.tsx):
// their whole V60 range above, and below it a part of this grinder's ring, larger.
// Only sizes of a picture. The settings themselves come from recipeCards.ts.
import { defaultRules } from '../engine';
import type { DialView } from './recipeCards';

export const WIDE = 358; // the picture, edge to edge
const INSET = 16; // their scale ends before the edge
const NARROWEST = 1.3; // the ring shows at least this much of the dial
const APART = 0.6; // and the two marks beside the start are at most this part of it apart
const EDGE = 0.04; // a bit of their scale past the last thing on it
const ROOM = { numbers: 90, lines: 5 }; // what one unit of the dial, and one line, need to be told apart
const { step_unit } = defaultRules.gear.grinder.dial;

export interface ScalesLook {
  window: [number, number]; // the part of this grinder's dial on the ring
  lens: [number, number]; // the same part, as places on their scale
  shown: [number, number]; // all of their scale that is drawn, in places
  number_every: number;
  line_every: number;
}

export function scalesLook({ place, mine: [low, high], theirs_here, own, start }: DialView): ScalesLook {
  const across = Math.max(NARROWEST, Math.abs(own - theirs_here) / APART);
  const window: [number, number] = [start - across / 2, start + across / 2];
  const lens = window.map((v) => (v - low) / (high - low)) as [number, number];
  const unit = WIDE / across;
  return {
    window, lens,
    shown: [Math.min(0, place, lens[0]) - EDGE, Math.max(1, place, lens[1]) + EDGE],
    number_every: unit >= ROOM.numbers ? step_unit * 5 : step_unit * 10,
    line_every: unit * step_unit >= ROOM.lines ? step_unit : step_unit * 5,
  };
}

export const onRing = ({ window: [from, to] }: ScalesLook, v: number) => ((v - from) / (to - from)) * WIDE;
export const onTheirs = ({ shown: [from, to] }: ScalesLook, p: number) => INSET + ((p - from) / (to - from)) * (WIDE - 2 * INSET);
