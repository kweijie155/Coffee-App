// Saves that touch more than one store. Each is one transaction, so it happens
// completely or not at all. An anchor is a copy of one shot or brew,
// so it has to follow when that one, or its bag, is edited or deleted.
import type { RoastClass } from '../engine';
import { restoreBackup, type Backup } from '../storage/backup';
import { db, newId } from '../storage/db';
import { beansPhotoId } from '../storage/photos';
import type { Anchor, Bag, Bean, Brew, FilterAnchor, Shot } from '../storage/types';
import { brewGear, saveBrewDraft, type BrewDraft } from './brewDraft';
import { forgetDrafts } from './draft';
import { filterAnchorFrom, isBalancedBrew } from './filterLearning';
import { anchorFrom, buildLog, isBalancedStraight } from './learning';
import type { LogData } from './log';
import { sessionState } from './session';
import { saveDraft, shotGear, type ShotDraft } from './shotDraft';

// What the shot form and the brew form give, for a new one or an edited one.
export type PulledShot = Pick<Shot,
  | 'dose_g' | 'yield_g' | 'time_s' | 'first_drip_s' | 'grind_setting' | 'grind_rpm' | 'timer_source' | 'feed_method' | 'tca_preset' | 'flush_level' | 'flush_s' | 'drink_type' | 'notes' | 'taste'
  | 'spurts' | 'uneven_side' | 'channeling_seen'>;
export type MadeBrew = Pick<Brew, 'dose_g' | 'water_g' | 'water_temp_c' | 'grind_setting' | 'grind_rpm' | 'total_time_s' | 'drawdown' | 'notes' | 'taste'>;

// A new shot. Everything the form didn't ask is as it was when K pulled it, not
// as it is when this is saved. Gives back its id.
export async function saveNewShot(d: ShotDraft, pulled: PulledShot, data: LogData): Promise<string> {
  const bag = data.bags.find((b) => b.id === d.bag_id)!;
  const pulledAt = new Date(d.lever_up_at ?? d.typed_at ?? d.recommendation.created_at);
  const session = sessionState(data.shots, data.events, pulledAt);
  const shot: Shot = {
    id: newId(), recommendation_id: newId(), bean_id: bag.bean_id, bag_id: bag.id, timestamp: pulledAt.toISOString(), ...(d.recipe_id === undefined ? {} : { recipe_id: d.recipe_id }), plan: d.plan, ...pulled, ...(d.gear ?? shotGear(bag, data.settings)),
    days_off_roast: d.recommendation.days_off_roast ?? 0, warmup_minutes: session.warmupMinutes,
    idle_minutes_before_shot: session.minutesSinceShot === null ? null : Math.floor(session.minutesSinceShot),
    milk_drinks_before_shot: session.milkDrinksBefore, session_shot_index: session.nextShotIndex, flow_control: 'none', preinfusion_mode: 'stock',
  };
  await db.transaction('rw', db.shots, db.recommendations, async () => {
    await db.recommendations.add({ id: shot.recommendation_id, bag_id: bag.id, created_at: d.recommendation.created_at, recommendation: d.recommendation });
    await db.shots.add(shot);
  });
  saveDraft(null);
  return shot.id;
}

// The same for a brew.
export async function saveNewBrew(d: BrewDraft, made: MadeBrew, data: LogData): Promise<string> {
  const bag = data.bags.find((b) => b.id === d.bag_id)!;
  const brew: Brew = {
    id: newId(), recommendation_id: newId(), bean_id: bag.bean_id, bag_id: bag.id, recipe_id: d.recipe_id, timestamp: new Date(d.started_at ?? d.typed_at ?? d.recommendation.created_at).toISOString(), plan: d.plan,
    ...made, ...(d.gear ?? brewGear(bag, data.settings, buildLog(data).filter.gear.brewer)), days_off_roast: d.recommendation.days_off_roast ?? 0,
  };
  await db.transaction('rw', db.brews, db.recommendations, async () => {
    await db.recommendations.add({ id: brew.recommendation_id, bag_id: bag.id, created_at: d.recommendation.created_at, recommendation: d.recommendation });
    await db.brews.add(brew);
  });
  saveBrewDraft(null);
  return brew.id;
}

// Import. An unsaved shot or brew goes too, but only once the new log is in.
export async function replaceEverything(backup: Backup): Promise<void> {
  await restoreBackup(backup);
  forgetDrafts();
}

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

// A bag that was added by mistake. With its only bag a coffee goes too, with its photos
// and its recipes, and so does a roaster that nothing else is from. A bag with shots or
// brews stays: they belong to it, and the app has learned from them.
export async function deleteBag({ id, bean_id }: Bag): Promise<void> {
  await db.transaction('rw', [db.bags, db.beans, db.photos, db.roasters, db.shots, db.brews], async () => {
    const logged = (await db.shots.where({ bag_id: id }).count()) + (await db.brews.filter((b) => b.bag_id === id).count());
    if (logged > 0) throw new Error('This bag has shots or brews');
    await db.bags.delete(id);
    if ((await db.bags.where({ bean_id }).count()) > 0) return;
    const roasterId = (await db.beans.get(bean_id))?.roaster_id;
    await db.photos.bulkDelete([bean_id, beansPhotoId(bean_id)]);
    await db.beans.delete(bean_id);
    if (roasterId && (await db.beans.where({ roaster_id: roasterId }).count()) === 0) await db.roasters.delete(roasterId);
  });
}

// Another guess at the roast level, for a coffee without one on its bag. An anchor is
// compared with the coffee it was set on, so it follows.
export async function guessRoast(data: LogData, bean: Bean, level: RoastClass): Promise<void> {
  const after = { ...data, beans: new Map(data.beans).set(bean.id, { ...bean, roast_class_resolved: level }) };
  const mine = new Set(data.bags.filter((b) => b.bean_id === bean.id).map((b) => b.id));
  await db.transaction('rw', db.beans, db.anchors, async () => {
    await db.beans.update(bean.id, { roast_class_resolved: level });
    await refreshAnchors(after, (a) => mine.has(a.bag_id));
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
