import type { DrinkType } from '../engine';
import type { Bag } from '../storage/types';
import { isShot } from './collection';
import { readStored, useStored, writeStored } from './data';
import { withoutOwnGrind, type OwnGrinds } from './grind';
import type { LogData, LogEntry } from './log';
import { withRepeat, type Repeats } from './repeat';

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
export function putOnCounter(bagId: string, mode?: Mode, drink?: DrinkType): void {
  writeStored('bag', bagId);
  if (!mode) return;
  const picks = readStored<Picks>('picks') ?? {};
  writeStored('mode', mode);
  writeStored('picks', { ...picks, [bagId]: { ...picks[bagId], mode, ...(drink && { drink }) } });
}

// "Use again": the same, with the settings of this shot or brew (repeat.ts). A grind K
// set on the ring before that was for another recipe.
export function putBack(entry: LogEntry, bag: Bag, data: Pick<LogData, 'shots' | 'brews'>): void {
  const [mode, drink]: [Mode, DrinkType?] = isShot(entry) ? ['espresso', entry.drink_type] : ['filter'];
  writeStored('repeat', withRepeat(readStored<Repeats>('repeat') ?? {}, bag.id, entry, data));
  writeStored('grind', withoutOwnGrind(readStored<OwnGrinds>('grind') ?? {}, `${bag.id} ${mode}`));
  putOnCounter(bag.id, mode, drink);
}
