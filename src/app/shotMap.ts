// The map over the ring on Dial in: where each shot or brew of a bag stood on the dial,
// and what that did to its taste. src/ui/ShotMap.tsx draws it.
import { MAP_SHOTS } from '../config';
import type { LogEntry } from './log';
import { feel } from './words';

export interface Bead {
  id: string;
  grind: number;
  taste: number | null; // from -2, very sour, to 2, very bitter. null: choked, so not tasted
  feel: ReturnType<typeof feel>;
  under: number; // how many lie under it, on the same spot
}

// entries: oldest first.
export function shotMap(entries: LogEntry[]): Bead[] {
  const beads: Bead[] = [];
  for (const { id, grind_setting: grind, taste: t } of entries.slice(-MAP_SHOTS)) {
    const taste = t?.extraction ?? null;
    beads.push({ id, grind, taste, feel: feel(t), under: beads.filter((b) => b.grind === grind && b.taste === taste).length });
  }
  return beads;
}

// How many of these K has seen on the map before. The rest is drawn in front of K.
export function seenBefore(before: string[], ids: string[]): number {
  const fresh = ids.findIndex((id) => !before.includes(id));
  return fresh < 0 ? ids.length : fresh;
}
