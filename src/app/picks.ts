import type { DrinkType } from '../engine';
import { useStored } from './data';

export type Mode = 'espresso' | 'filter';
type Picks = Record<string, { mode?: Mode; drink?: DrinkType }>;

// What K last chose for each bag, on Today and on its recipes. So the bag for filter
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
