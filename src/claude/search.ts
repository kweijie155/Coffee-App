// The searches for recipes, one for each coffee and way of brewing. A search takes a
// minute or two, so it goes on while K looks at another screen, and what it found
// waits here until K comes back for it. They are gone when the app is closed.
import { useSyncExternalStore } from 'react';
import { holdScreenOn } from '../app/device';
import { parseRecipes, type ReadRecipe } from '../parser/recipe';
import { askHelper, type Helper } from './helper';
import { ClaudeProblem } from './problem';
import { pageAt, START, type Page, type Progress } from './stream';

export type Search =
  | { is: 'going'; progress: Progress }
  | { is: 'done'; text: string; pages: Page[] }
  | { is: 'failed'; problem: ClaudeProblem };

const searches = new Map<string, { now: Search; stop: () => void }>();
const watchers = new Set<() => void>();
const changed = () => watchers.forEach((tell) => tell());

export const searchFor = (key: string): Search | null => searches.get(key)?.now ?? null;
export function useSearch(key: string): Search | null {
  return useSyncExternalStore((tell) => { watchers.add(tell); return () => watchers.delete(tell); }, () => searchFor(key));
}

export async function startSearch(key: string, helper: Helper, question: string): Promise<void> {
  dropSearch(key);
  const stop = new AbortController();
  const letGo = holdScreenOn(); // iPhones cut the connection when the screen goes off
  const mine = { now: { is: 'going', progress: START } as Search, stop: () => stop.abort() };
  const is = (now: Search) => {
    mine.now = now;
    if (searches.get(key) === mine) changed();
  };
  searches.set(key, mine);
  changed();
  try {
    is({ is: 'done', ...(await askHelper(helper, { question, search: true }, (progress) => is({ is: 'going', progress }), stop.signal)) });
  } catch (e) {
    is({ is: 'failed', problem: ClaudeProblem.from(e) });
  } finally {
    letGo();
  }
}

// Stops it, or forgets what it found.
export function dropSearch(key: string): void {
  searches.get(key)?.stop();
  if (searches.delete(key)) changed();
}

// The recipes in what Claude found. When it names a page that never came up, or none,
// K gets to see that.
export const recipesIn = ({ text, pages }: { text: string; pages: Page[] }): ReadRecipe[] =>
  parseRecipes(text).map((r) => (r.url && pageAt(pages, r.url) ? r : { ...r, page_seen: false as const }));
