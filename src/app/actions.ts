// Saves that touch more than one store. An anchor is a copy of one shot or brew,
// so it has to follow when that one, or its bag, is edited or deleted.
import type { RoastClass } from '../engine';
import { db, newId } from '../storage/db';
import type { Anchor, Bean, Brew, FilterAnchor, Shot } from '../storage/types';
import { filterAnchorFrom, isBalancedBrew } from './filterLearning';
import { anchorFrom, buildLog, isBalancedStraight } from './learning';
import type { LogData } from './log';

export async function saveAnchor(shot: Shot, data: LogData): Promise<void> {
  await db.anchors.add(anchorFrom(shot, data, newId(), new Date()));
}
export async function saveFilterAnchor(brew: Brew, data: LogData): Promise<void> {
  await db.anchors.add(filterAnchorFrom(brew, data, newId(), new Date()));
}

type AnyAnchor = Anchor | FilterAnchor;

// What should happen to the anchors a change touched: made again from the
// changed shot or brew, or removed when that is gone or no longer balanced.
export function anchorsAfter(data: LogData, touched: (a: AnyAnchor) => boolean): { put: AnyAnchor[]; remove: string[] } {
  const log = buildLog(data);
  const put: AnyAnchor[] = [];
  const remove: string[] = [];
  for (const a of data.anchors.filter(touched)) {
    const shot = data.shots.find((s) => s.id === a.shot_id);
    if (shot && isBalancedStraight(log, shot)) put.push(anchorFrom(shot, data, a.id, new Date(a.created_at)));
    else remove.push(a.id);
  }
  for (const a of data.filterAnchors.filter(touched)) {
    const brew = data.brews.find((b) => b.id === a.brew_id);
    if (brew && isBalancedBrew(log.filter, brew)) put.push(filterAnchorFrom(brew, data, a.id, new Date(a.created_at)));
    else remove.push(a.id);
  }
  return { put, remove };
}

// Call inside a transaction that includes db.anchors.
export async function refreshAnchors(data: LogData, touched: (a: AnyAnchor) => boolean): Promise<void> {
  const { put, remove } = anchorsAfter(data, touched);
  await db.anchors.bulkPut(put);
  await db.anchors.bulkDelete(remove);
}

export async function saveEditedShot(shot: Shot, data: LogData): Promise<void> {
  const after = { ...data, shots: data.shots.map((s) => (s.id === shot.id ? shot : s)) };
  await db.transaction('rw', db.shots, db.anchors, async () => {
    await db.shots.put(shot);
    await refreshAnchors(after, (a) => a.kind !== 'filter' && a.shot_id === shot.id);
  });
}

export async function deleteShot(shot: Shot, data: LogData): Promise<void> {
  const after = { ...data, shots: data.shots.filter((s) => s.id !== shot.id) };
  await db.transaction('rw', db.shots, db.recommendations, db.anchors, async () => {
    await db.shots.delete(shot.id);
    await db.recommendations.delete(shot.recommendation_id);
    await refreshAnchors(after, (a) => a.kind !== 'filter' && a.shot_id === shot.id);
  });
}

export async function saveEditedBrew(brew: Brew, data: LogData): Promise<void> {
  const after = { ...data, brews: data.brews.map((b) => (b.id === brew.id ? brew : b)) };
  await db.transaction('rw', db.brews, db.anchors, async () => {
    await db.brews.put(brew);
    await refreshAnchors(after, (a) => a.kind === 'filter' && a.brew_id === brew.id);
  });
}

export async function deleteBrew(brew: Brew, data: LogData): Promise<void> {
  const after = { ...data, brews: data.brews.filter((b) => b.id !== brew.id) };
  await db.transaction('rw', db.brews, db.recommendations, db.anchors, async () => {
    await db.brews.delete(brew.id);
    await db.recommendations.delete(brew.recommendation_id);
    await refreshAnchors(after, (a) => a.kind === 'filter' && a.brew_id === brew.id);
  });
}

// The roast level on the bag, for a coffee K saves. Null for a guess. Another
// level picked before the bag is dialed in fixes a typing mistake; after that
// it's a correction, and the printed level stays what it was.
export function printedLevel(before: { bean: Bean; guessed: boolean } | null, now: { level: RoastClass; guessed: boolean; dialedIn: boolean; offered: RoastClass | null }): RoastClass | null {
  if (now.guessed) return null;
  if (!before || before.guessed) return now.offered ?? now.level;
  const was = before.bean.roast_class_printed ?? before.bean.roast_class_resolved;
  const corrected = was !== before.bean.roast_class_resolved;
  return now.dialedIn || corrected ? was : now.level;
}

type Corrections = Partial<Record<RoastClass, RoastClass>>;

// Remembers that a roaster's printed level turned out to be another one, or
// forgets it when it turned out right after all.
export function correctRoast(old: Corrections = {}, printed: RoastClass, to: RoastClass): Corrections {
  const { [printed]: _replaced, ...rest } = old;
  return printed === to ? rest : { ...rest, [printed]: to };
}
