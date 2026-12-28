import { newId } from '../storage/db';

// A photo of a bag, taken on another screen, on its way to the form that reads it. A
// photo doesn't fit into the address of a screen, so it waits here under a number, and
// the number goes along. When the app is opened again, it's gone.
let waiting: { id: string; files: File[] } | null = null;

export function hand(files: File[]): string {
  waiting = { id: newId(), files };
  return waiting.id;
}
export const handed = (id: unknown): File[] | null => (waiting && waiting.id === id ? waiting.files : null);
