// Everything saved on the phone, as the learning code reads it.
import type { Anchor, AppEvent, Bag, Bean, Brew, FilterAnchor, Roaster, Settings, Shot } from '../storage/types';

export interface LogData {
  settings: Settings;
  roasters: Roaster[];
  beans: Map<string, Bean>;
  bags: Bag[];
  shots: Shot[];
  brews: Brew[];
  events: AppEvent[];
  anchors: Anchor[]; // for espresso
  filterAnchors: FilterAnchor[];
}

export const ms = (iso: string) => Date.parse(iso);
export const byTime = (a: Pick<Shot, 'timestamp'>, b: Pick<Shot, 'timestamp'>) => ms(a.timestamp) - ms(b.timestamp);

// Both kinds in one list. Only a shot has a yield.
export type LogEntry = Shot | Brew;
export const newestFirst = (shots: Shot[], brews: Brew[]): LogEntry[] => [...shots, ...brews].sort((a, b) => byTime(b, a));

// Learning can start again, and nothing from before then counts. Shots and brews
// from the same stretch have the same number.
export const eraOf = (at: number, starts: number[]) => starts.filter((t) => t <= at).length;
