// A shot or brew K has started but not saved yet. It is kept on the phone, so
// closing the app or leaving the screen loses neither the recipe, the time nor
// the answers.
import { UNDO_MS } from '../config';
import { pyRound } from '../engine';
import type { Bag } from '../storage/types';
import { readStored, writeStored } from './data';

// A timer compares two times instead of counting ticks, so it stays right even if
// the phone pauses the page.
export const secondsSince = (start: number, now: number) => pyRound(Math.max(0, now - start) / 1000, 1);

// The one K cancelled last, shot or brew, for the Undo button on Today.
let dropped: { key: string; draft: unknown; at: number } | null = null;

export function draftStore<T extends { bag_id: string }>(key: string) {
  function save(draft: T | null): void {
    if (draft) dropped = null;
    writeStored(key, draft);
  }
  return {
    save,
    drop(draft: T): void {
      save(null);
      dropped = { key, draft, at: Date.now() };
    },
    dropped: (): T | null => (dropped?.key === key && Date.now() - dropped.at < UNDO_MS ? (dropped.draft as T) : null),
    // Null as well when the bag is gone, which an import can cause.
    read(bags: Bag[]): T | null {
      const draft = readStored<T>(key);
      return draft && bags.some((b) => b.id === draft.bag_id) ? draft : null;
    },
  };
}
