// What the brew log teaches (SPEC 6.5). As in learning.ts nothing here is saved:
// it is worked out from the brews, the events and the confirmed anchors.
import { defaultRules, normaliseFilterAnchor, prepareBean, replayBrews, type BrewPlan, type BrewSuggestion, type Rules } from '../engine';
import { beanInput } from '../storage/bags';
import type { AppEvent, Bag, Brew, FilterAnchor } from '../storage/types';
import { byTime, eraOf, ms, type LogData } from './log';
import { recipeInUse } from './recipes';

// The brews of one bag that can be compared: the same recipe, brewer and paper,
// and nothing in between that starts the learning again. Each has the suggestion
// that followed.
export interface BrewLog {
  brews: Brew[]; // oldest first
  suggestions: BrewSuggestion[];
}
const EMPTY: BrewLog = { brews: [], suggestions: [] };

type Gear = Pick<Brew, 'recipe_id' | 'brewer' | 'filter_paper'>;

export interface FilterLog {
  data: LogData;
  gear: Gear; // what the next brew uses, when its coffee has no recipe of its own
  starts: number[]; // when the learning started again
  logs: Map<string, BrewLog>;
}

// Another paper needs its own anchor, but going back to the old one brings its
// anchor back. Only burr work, or K, starts everything again (learning in
// filter_rules.json).
const restarts = (events: AppEvent[], rules: Rules) =>
  events.filter((e) => e.type === 're_anchor' || (e.type === 'gear_changed' && rules.fil.learning.re_anchor_on.includes(String(e.detail?.field)))).map((e) => ms(e.at));

const logKey = (bagId: string, g: Gear, era: number) => [bagId, g.recipe_id, g.brewer, g.filter_paper, era].join(' ');
const keyOf = (brew: Brew, starts: number[]) => logKey(brew.bag_id, brew, eraOf(ms(brew.timestamp), starts));

export function buildFilterLog(data: LogData, rules: Rules = defaultRules): FilterLog {
  const { settings } = data;
  const starts = restarts(data.events, rules);
  const recipe = rules.fil.recipes.find((r) => r.id === settings.filter_recipe_id);
  const gear = { recipe_id: settings.filter_recipe_id, brewer: recipe?.brewer ?? rules.gear.filter_brewer.id, filter_paper: settings.filter_paper };
  const groups = new Map<string, Brew[]>();
  for (const brew of [...data.brews].sort(byTime)) groups.set(keyOf(brew, starts), [...(groups.get(keyOf(brew, starts)) ?? []), brew]);
  const logs = new Map<string, BrewLog>();
  for (const [key, brews] of groups) {
    const bean = data.beans.get(brews[0].bean_id);
    if (!bean) continue;
    logs.set(key, { brews, suggestions: replayBrews(brews, { process: bean.process_normalised, recipe_id: brews[0].recipe_id, chirp_point: settings.chirp_point }, rules) });
  }
  return { data, gear, starts, logs };
}

// The log a brew belongs to, also from before the learning started again.
export const brewLogOf = (log: FilterLog, brew: Brew): BrewLog => log.logs.get(keyOf(brew, log.starts)) ?? EMPTY;

// The recipe for the next brew of a coffee: K's own from elsewhere, or the app's.
const recipeId = (log: FilterLog, beanId: string | undefined) => recipeInUse(log.data.beans.get(beanId ?? ''), 'filter')?.id ?? log.gear.recipe_id;

// The log the next brew of a bag follows.
export function currentBrewLog(log: FilterLog, bagId: string): BrewLog {
  const recipe_id = recipeId(log, log.data.bags.find((b) => b.id === bagId)?.bean_id);
  return log.logs.get(logKey(bagId, { ...log.gear, recipe_id }, log.starts.length)) ?? EMPTY;
}

// What followed a brew.
function suggestionFor(log: FilterLog, brew: Brew): BrewSuggestion | undefined {
  const { brews, suggestions } = brewLogOf(log, brew);
  return suggestions[brews.findIndex((b) => b.id === brew.id)];
}
export const isBalancedBrew = (log: FilterLog, brew: Brew): boolean => suggestionFor(log, brew)?.balanced === true;

// --- The anchor ------------------------------------------------------------------

const sameGear = (a: Pick<Gear, 'brewer' | 'filter_paper'>, b: Pick<Gear, 'brewer' | 'filter_paper'>) => a.brewer === b.brewer && a.filter_paper === b.filter_paper;
const isCurrent = (log: FilterLog, at: string) => eraOf(ms(at), log.starts) === log.starts.length;

// The anchor for the brewer and paper in use: the last one K saved.
export const activeFilterAnchor = (log: FilterLog): FilterAnchor | null =>
  log.data.filterAnchors
    .filter((a) => sameGear(a, log.gear) && isCurrent(log, a.brew_at))
    .sort((a, b) => ms(a.created_at) - ms(b.created_at))
    .at(-1) ?? null;

// While this paper has no anchor, the recipe starts from the newest one of
// another paper for the same brewer (learning.other_paper).
export const otherPaperAnchor = (log: FilterLog): FilterAnchor | null =>
  activeFilterAnchor(log) ? null
    : log.data.filterAnchors.filter((a) => a.brewer === log.gear.brewer && isCurrent(log, a.brew_at)).sort((a, b) => ms(a.created_at) - ms(b.created_at)).at(-1) ?? null;

// The newest balanced brew that could become the anchor, or null when the anchor
// in use is already as new.
export function filterAnchorCandidate(log: FilterLog): Brew | null {
  const newest = log.data.brews.filter((b) => sameGear(b, log.gear) && isCurrent(log, b.timestamp) && isBalancedBrew(log, b)).sort(byTime).at(-1);
  const anchor = activeFilterAnchor(log);
  return newest && (!anchor || ms(newest.timestamp) > ms(anchor.brew_at)) ? newest : null;
}

export function filterAnchorFrom(brew: Brew, data: Pick<LogData, 'beans' | 'bags' | 'settings'>, id: string, now: Date, rules: Rules = defaultRules): FilterAnchor {
  const bag = data.bags.find((b) => b.id === brew.bag_id)!;
  const bean = prepareBean(beanInput(data.beans.get(bag.bean_id)!, bag, data.settings, new Date(brew.timestamp)), rules);
  return {
    id, kind: 'filter', created_at: now.toISOString(), brew_id: brew.id, brew_at: brew.timestamp, bag_id: brew.bag_id,
    brewer: brew.brewer, filter_paper: brew.filter_paper, setting: brew.grind_setting,
    context: {
      roast_class: bean.roast_class, roast_confidence: bean.roast_confidence, process: bean.process ?? null, altitude_band: bean.altitude_band,
      recipe_id: brew.recipe_id, rpm: brew.grind_rpm ?? null, dose_g: brew.dose_g, water_g: brew.water_g, water_temp_c: brew.water_temp_c,
    },
  };
}

// The setting an anchor gives the baseline coffee, which every recipe adds its
// own offsets to.
export const normalised = (a: FilterAnchor, rules: Rules = defaultRules): number => normaliseFilterAnchor(a.setting, a.context, a.context.recipe_id, rules);

// --- One bag ---------------------------------------------------------------------

export interface FilterLearning {
  recipe_id: string;
  anchor: FilterAnchor | null;
  otherPaper: FilterAnchor | null; // what the recipe starts from while there is no anchor
  again: { brew: Brew; plan: BrewPlan } | null; // K's last balanced brew of this coffee, from another bag
  log: BrewLog; // what the next brew follows
  repeats?: Brew; // the one K chose to repeat (repeat.ts). It is the last one in log then
}

export function learnFilterFor(log: FilterLog, bag: Bag): FilterLearning {
  const recipe_id = recipeId(log, bag.bean_id);
  const [brew] = log.data.brews
    .filter((b) => b.bean_id === bag.bean_id && b.bag_id !== bag.id && b.recipe_id === recipe_id && sameGear(b, log.gear) && isCurrent(log, b.timestamp) && isBalancedBrew(log, b))
    .sort((a, b) => byTime(b, a));
  const again = brew ? { brew, plan: suggestionFor(log, brew)!.next } : null;
  return { recipe_id, anchor: activeFilterAnchor(log), otherPaper: otherPaperAnchor(log), again, log: currentBrewLog(log, bag.id) };
}
