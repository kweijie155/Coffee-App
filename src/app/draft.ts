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

// The one K cancelled last, shot or brew, for the Undo button on Dial in.
let dropped: { key: string; draft: unknown; at: number } | null = null;

const KEYS: string[] = [];

// complete: whether a kept draft has all that the screens need. One from another
// version of the app may not.
export function draftStore<T extends { bag_id: string }>(key: string, complete: (d: T) => boolean) {
  KEYS.push(key);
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
      return draft && bags.some((b) => b.id === draft.bag_id) && complete(draft) ? draft : null;
    },
  };
}

// The recipes that something started but not saved needs, also when K just
// cancelled it and may bring it back.
export const draftRecipes = (): string[] =>
  [...KEYS.map((key) => readStored(key)), dropped?.draft].flatMap((d) => (d as { recipe_id?: string } | null | undefined)?.recipe_id ?? []);

// After an import. An unsaved shot or brew belongs to the log that was replaced.
export function forgetDrafts(): void {
  dropped = null;
  for (const key of KEYS) writeStored(key, null);
}

// Did K change any answer, compared with what the form opened with?
export const isEdited = <T extends object>(start: T, now: T): boolean => (Object.keys(start) as (keyof T)[]).some((key) => JSON.stringify(now[key]) !== JSON.stringify(start[key]));
