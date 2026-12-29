// While K only looks, one picture on the screen does something small now and then: light
// runs over a bag, steam rises. Which one and when is decided here, what it does is in
// src/motion.css.

const AFTER_TOUCH_MS = 2500; // K may still be reading what the tap has changed
const RESTS_MS = 60_000; // nobody is looking any more, and it would only use the battery
const BETWEEN_MS = [4000, 7000];

export interface Quiet { since_touch_ms: number; hidden: boolean } // a touch, or a scroll

export const rests = ({ since_touch_ms, hidden }: Quiet) => hidden || since_touch_ms >= RESTS_MS;

// there: the pictures on the screen now. last: the one that moved last. chance: 0 to 1.
export function nextTurn<T>(there: readonly T[], last: T | null, quiet: Quiet, chance: number): T | null {
  if (rests(quiet) || quiet.since_touch_ms < AFTER_TOUCH_MS) return null;
  const others = there.filter((picture) => picture !== last);
  const from = others.length > 0 ? others : there;
  return from[Math.floor(chance * from.length)] ?? null;
}

export const pause = (chance: number) => BETWEEN_MS[0] + chance * (BETWEEN_MS[1] - BETWEEN_MS[0]);
