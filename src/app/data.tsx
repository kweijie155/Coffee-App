// All saved data, shared with every screen and kept up to date. One person's
// coffee log is small, so loading everything at once keeps the screens simple.
import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { db, getSettings } from '../storage/db';
import type { AppEvent, BackupState, Bag, Bean, Roaster, Settings, Shot } from '../storage/types';
import { byTime } from './plan';

export interface Data {
  settings: Settings;
  backup: BackupState | undefined;
  roasters: Roaster[];
  beans: Map<string, Bean>;
  bags: Bag[]; // newest first
  shots: Shot[]; // oldest first
  events: AppEvent[];
}

const DataContext = createContext<Data | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const data = useLiveQuery(async (): Promise<Data> => {
    const [settings, backup, roasters, beans, bags, shots, events] = await Promise.all([
      getSettings(), db.settings.get('backup'), db.roasters.toArray(), db.beans.toArray(), db.bags.toArray(), db.shots.toArray(), db.events.toArray(),
    ]);
    return {
      settings,
      backup: backup as BackupState | undefined,
      roasters: roasters.sort((a, b) => a.name.localeCompare(b.name)),
      beans: new Map(beans.map((b) => [b.id, b])),
      bags: bags.sort((a, b) => b.created_at.localeCompare(a.created_at)),
      shots: shots.sort(byTime),
      events,
    };
  }, []);
  if (!data) return null;
  return <DataContext.Provider value={data}>{children}</DataContext.Provider>;
}

export function useData(): Data {
  const data = useContext(DataContext);
  if (!data) throw new Error('useData needs a DataProvider around it');
  return data;
}

// The time now, updated on a timer so ages and warm-up minutes stay right.
export function useNow(everyMs: number): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}

// Small choices worth remembering between visits, such as the bag on Today.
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
  if (value === null) localStorage.removeItem(`coffee-${key}`);
  else localStorage.setItem(`coffee-${key}`, JSON.stringify(value));
}

export function bagTitle(bean: Bean | undefined, roasters: Roaster[]): string {
  if (!bean) return 'Unknown coffee';
  const roaster = roasters.find((r) => r.id === bean.roaster_id)?.name;
  const coffee = bean.coffee_name || bean.origin_country;
  return [roaster, coffee].filter(Boolean).join(', ') || 'Unnamed coffee';
}
