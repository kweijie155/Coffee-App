// All saved data, shared with every screen and kept up to date. One person's
// coffee log is small, so loading everything at once keeps the screens simple.
import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { UNDO_MS } from '../config';
import type { Rules } from '../engine';
import { db, getSettings } from '../storage/db';
import type { Anchor, BackupState, FilterAnchor } from '../storage/types';
import { buildLog, type LearningLog } from './learning';
import { byTime, type LogData } from './log';
import { watchOpening } from './opens';

// roasters by name, bags newest first, shots and brews oldest first.
export interface Data extends LogData {
  backup: BackupState | undefined;
  log: LearningLog; // everything the shots and brews taught
  rules: Rules; // the app's, with K's own filter recipes next to the app's own
}

const DataContext = createContext<Data | null>(null);

// after: the first screen waits for this too. stuck: what K sees while the phone doesn't
// open what the app saved. If the data comes after all, the app goes on by itself.
export function DataProvider({ after, stuck, children }: { after: Promise<unknown> | null; stuck: (why: Error) => ReactNode; children: ReactNode }) {
  const data = useLiveQuery(async (): Promise<Data> => {
    const [settings, backup, roasters, beans, bags, shots, brews, events, anchors] = await Promise.all([
      getSettings(), db.settings.get('backup'), db.roasters.toArray(), db.beans.toArray(), db.bags.toArray(), db.shots.toArray(), db.brews.toArray(), db.events.toArray(), db.anchors.toArray(),
    ]);
    const rows: LogData = {
      settings,
      roasters: roasters.sort((a, b) => a.name.localeCompare(b.name)),
      beans: new Map(beans.map((b) => [b.id, b])),
      bags: bags.sort((a, b) => b.created_at.localeCompare(a.created_at)),
      shots: shots.sort(byTime),
      brews: brews.sort(byTime),
      events,
      anchors: anchors.filter((a): a is Anchor => a.kind !== 'filter'),
      filterAnchors: anchors.filter((a): a is FilterAnchor => a.kind === 'filter'),
    };
    const log = buildLog(rows);
    return { ...rows, backup: backup as BackupState | undefined, log, rules: log.rules };
  }, []);
  const missing = !data;
  const [why, setWhy] = useState<Error | null>(null);
  useEffect(() => (missing ? watchOpening(db, setWhy) : undefined), [missing]);
  const [waits, setWaits] = useState(after !== null);
  useEffect(() => void after?.then(() => setWaits(false)), [after]);
  if (waits) return null;
  if (!data) return why && stuck(why);
  return <DataContext.Provider value={data}>{children}</DataContext.Provider>;
}

export function useData(): Data {
  const data = useContext(DataContext);
  if (!data) throw new Error('useData needs a DataProvider around it');
  return data;
}

// The time now, updated on a timer so ages and warm-up minutes stay right. New
// data moves it on too: something saved a second ago would otherwise be in the
// future until the next tick, and be left out.
export function useNow(everyMs: number): Date {
  const data = useContext(DataContext);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return useMemo(() => new Date(), [data, tick]);
}

// Offers to undo the last thing, for a few seconds.
export interface Undo { text: string; run: () => void }
export function useUndo(first: () => Undo | null = () => null) {
  const [undo, setUndo] = useState(first);
  useEffect(() => {
    if (!undo) return;
    const id = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(id);
  }, [undo]);
  return [undo, setUndo] as const;
}

// Small choices worth remembering between visits, such as the bag on Dial in.
export function useStored<T>(key: string, initial: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => readStored(key) ?? initial);
  return [value, (v: T) => { setValue(v); writeStored(key, v); }];
}
export function readStored<T>(key: string): T | null {
  try {
    const text = localStorage.getItem(`coffee-${key}`);
    return text === null ? null : (JSON.parse(text) as T);
  } catch {
    return null;
  }
}
export function writeStored(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(`coffee-${key}`);
    else localStorage.setItem(`coffee-${key}`, JSON.stringify(value));
  } catch (e) {
    console.error(e); // The phone is full. The screen K is on works without it.
  }
}
