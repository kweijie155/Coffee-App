import type { DrinkType } from '../engine';
import { readStored, useStored, writeStored } from './data';

export type Mode = 'espresso' | 'filter';
type Picks = Record<string, { mode?: Mode; drink?: DrinkType }>;

// What K last chose for each bag, on Dial in and on its recipes. So the bag for filter
// opens on filter, and the one for milk drinks on its drink, without another tap.
export function usePicks(bagId: string | undefined) {
  const [lastMode, setLastMode] = useStored<Mode>('mode', 'espresso');
  const [picks, setPicks] = useStored<Picks>('picks', {});
  const picked = bagId === undefined ? undefined : picks[bagId];
  return {
    mode: picked?.mode ?? lastMode,
    drink: picked?.drink,
    pick(next: Picks[string]) {
      if (next.mode) setLastMode(next.mode);
      if (bagId !== undefined) setPicks({ ...picks, [bagId]: { ...picked, ...next } });
    },
  };
}

// The bag K takes next, chosen on another screen. The Dial in tab opens on it.
export function putOnCounter(bagId: string, mode?: Mode): void {
  writeStored('bag', bagId);
  if (!mode) return;
  const picks = readStored<Picks>('picks') ?? {};
  writeStored('mode', mode);
  writeStored('picks', { ...picks, [bagId]: { ...picks[bagId], mode } });
}
