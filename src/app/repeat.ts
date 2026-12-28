// "Use again": K takes the settings of a shot or a brew from before, instead of the
// app's next step. It holds until the next one of that bag is logged, like a grind K
// sets on the ring. Only which one it is gets stored, so a correction to it counts too.
import { defaultRules, type Recommendation } from '../engine';
import type { Bag, Bean, Brew, Settings, Shot } from '../storage/types';
import { isShot } from './collection';
import { brewLogOf, type FilterLearning } from './filterLearning';
import { beansSince, isSince, logOf, logUsing, recipeFor, type BagLearning, type LearningLog } from './learning';
import { byTime, type LogData, type LogEntry } from './log';
import type { Mode } from './picks';
import { recipeInUse, usingRecipe } from './recipes';
import { PAPER } from './words';

type Logged = Pick<LogData, 'shots' | 'brews'>;
export type Repeats = Record<string, { from: string; after: string | null }>;

const keyOf = (bagId: string, mode: Mode) => `${bagId} ${mode}`;
const lastOf = (bagId: string, entries: LogEntry[]) => entries.filter((e) => e.bag_id === bagId).sort(byTime).at(-1)?.id ?? null;

// The shot and the brew that K repeats with a bag. null: the app's own next step.
export function repeating(all: Repeats, bagId: string, { shots, brews }: Logged): { espresso: Shot | null; filter: Brew | null } {
  const find = <T extends LogEntry>(mode: Mode, entries: T[]) => {
    const kept = all[keyOf(bagId, mode)];
    return (kept && kept.after === lastOf(bagId, entries) && entries.find((e) => e.id === kept.from)) || null;
  };
  return { espresso: find('espresso', shots), filter: find('filter', brews) };
}

export const withRepeat = (all: Repeats, bagId: string, entry: LogEntry, { shots, brews }: Logged): Repeats => {
  const [mode, entries] = isShot(entry) ? ['espresso' as const, shots] : ['filter' as const, brews];
  return { ...all, [keyOf(bagId, mode)]: { from: entry.id, after: lastOf(bagId, entries) } };
};

export function withoutRepeat(all: Repeats, bagId: string, mode: Mode): Repeats {
  const { [keyOf(bagId, mode)]: _gone, ...rest } = all;
  return rest;
}

// The bag to repeat it with: its own while that is open, else an open one of the same
// coffee. null when there is none.
export function bagFor(entry: LogEntry, log: LearningLog): Bag | null {
  if (!isSince(log, entry)) return null;
  const open = log.data.bags.filter((b) => b.bean_id === entry.bean_id && b.status !== 'finished');
  return open.find((b) => b.id === entry.bag_id) ?? open.sort((a, b) => byTime({ timestamp: b.created_at }, { timestamp: a.created_at }))[0] ?? null;
}

// What K does differently now, so the same settings may give another cup.
export function differsNow(entry: LogEntry, now: Pick<Settings, 'feed_method' | 'espresso_rpm' | 'filter_paper'>): string | null {
  const rpm = isShot(entry) ? now.espresso_rpm : defaultRules.fil.rpm.default;
  const then = isShot(entry)
    ? entry.feed_method !== now.feed_method && (entry.feed_method === 'slow' ? 'You fed the beans slowly then, with the motor running' : 'You put the beans in all at once then')
    : entry.filter_paper !== now.filter_paper && `You used ${entry.filter_paper in PAPER && entry.filter_paper !== 'other' ? PAPER[entry.filter_paper] : 'another'} paper then`;
  const what = then || (entry.grind_rpm && rpm && entry.grind_rpm !== rpm && `The grinder ran at ${entry.grind_rpm} RPM then`);
  return what ? `${what}, so expect to adjust.` : null;
}

export interface Again { bean: Bean; rec: Recommendation; learning: BagLearning; filter: FilterLearning; repeats: LogEntry | null }

// The log as it was after one of its shots or brews, whose settings come next as they
// were. null when they come next already.
function backTo<S extends { balanced: boolean; kind: string; hold: P; next: P }, P>(id: string, entries: LogEntry[], suggestions: S[], isLast: boolean) {
  const i = entries.findIndex((e) => e.id === id);
  const was = suggestions[i];
  if (!was || (isLast && was.kind === 'dialed')) return null;
  return { to: i + 1, suggestions: [...suggestions.slice(0, i), { ...was, kind: was.balanced ? 'dialed' : 'checklist', variable: null, note: null, next: was.hold } as S] };
}

// The recipes for a bag, and what its next shot and brew follow: the last one, or the
// one K repeats, with the recipe that one was made with.
export function recipeAgain(log: LearningLog, bag: Bag, bean: Bean, now: Date, entry: LogEntry | null): Again {
  const own = { bean, ...recipeFor(log, bag, bean, now), repeats: null };
  if (!entry) return own;
  const mode = isShot(entry) ? 'espresso' : 'filter';
  const found = bean.recipes?.some((r) => r.id === entry.recipe_id) ? entry.recipe_id! : null;
  const isLast = isShot(entry) ? own.learning.log.shots.at(-1)?.id === entry.id : own.filter.log.brews.at(-1)?.id === entry.id;
  const using = (recipeInUse(bean, mode)?.id ?? null) === found ? bean : usingRecipe(bean, mode, found);
  const made = using === bean ? own : { bean: using, ...recipeFor(logUsing(log, using), bag, using, now) };
  if (isShot(entry)) {
    const { shots, suggestions } = logOf(log, entry);
    const back = backTo(entry.id, shots, suggestions, isLast);
    if (!back) return own;
    const learning = { ...made.learning, log: { shots: shots.slice(0, back.to), suggestions: back.suggestions }, shift: beansSince(log, bag, bean, entry, now), repeats: entry };
    return { ...made, learning, repeats: entry };
  }
  const { brews, suggestions } = brewLogOf(log.filter, entry);
  const back = backTo(entry.id, brews, suggestions, isLast);
  return back ? { ...made, filter: { ...made.filter, log: { brews: brews.slice(0, back.to), suggestions: back.suggestions }, repeats: entry }, repeats: entry } : own;
}
