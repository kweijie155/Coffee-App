// Two shots or two brews of one coffee beside each other: every number of both, how
// this one differs, and what the taste can be put down to.
import { defaultRules, pyRound, stateDegrees, valveOpensAt, type Rules, type Taste } from '../engine';
import type { Brew, Shot } from '../storage/types';
import type { IconName } from '../ui/Icon';
import { isShot } from './collection';
import { isBalancedBrew } from './filterLearning';
import { grindChange } from './grind';
import { isBalancedShot, type LearningLog } from './learning';
import { newestFirst, type LogEntry } from './log';
import { clock, dayCount, dial, DRAWDOWN, FEED, FLUSH, PAPER, tasteLine } from './words';

export interface Row {
  name: string;
  icon: IconName;
  here: string; // of the one K looks at
  there: string; // of the one beside it
  by: string | null; // how this one differs. null: it doesn't
}
export interface Compared { rows: Row[]; says: string }

// The others of that coffee that were made the same way: its own bag first, then newest first.
export function besides(entry: LogEntry, all: LogEntry[]): LogEntry[] {
  const others = all.filter((e) => e.id !== entry.id && e.bean_id === entry.bean_id && isShot(e) === isShot(entry));
  const sorted = newestFirst(others.filter(isShot), others.filter((e): e is Brew => !isShot(e)));
  const own = (e: LogEntry) => e.bag_id === entry.bag_id;
  return [...sorted.filter(own), ...sorted.filter((e) => !own(e))];
}

// The one to begin with: the last balanced one of the bag. Beside that one itself, or
// without one, the one before it, and beside the first the next.
export function firstChoice(entry: LogEntry, others: LogEntry[], log: LearningLog): LogEntry | null {
  const own = others.filter((e) => e.bag_id === entry.bag_id);
  const good = (e: LogEntry) => (isShot(e) ? isBalancedShot(log, e) : isBalancedBrew(log.filter, e));
  return (!good(entry) && own.find(good)) || own.find((e) => e.timestamp < entry.timestamp) || own.at(-1) || others[0] || null;
}

// --- The rows ----------------------------------------------------------------------

// setting: what K chose, by its name in a sentence, once the two are further apart than
// what counts as the same.
type Line = Row & { setting?: string | false };

const sign = (n: number, [more, less]: [string, string]) => (n > 0 ? more : less);
const amount = (here: number, there: number, unit: string, words: [string, string]) => {
  const by = pyRound(here - there, 1);
  return by === 0 ? null : `${Math.abs(by)} ${unit} ${sign(by, words)}`;
};
const other = (here: string, there: string) => (here === there ? null : 'different');
const ratio = (dose: number, out: number) => pyRound(out / dose, 1);
const [MORE, LONGER, HOTTER]: [string, string][] = [['more', 'less'], ['longer', 'shorter'], ['hotter', 'cooler']];

const tasteRow = (here: Taste | null, there: Taste | null): Line => ({ name: 'Taste', icon: 'spoon', here: tasteLine(here), there: tasteLine(there), by: other(tasteLine(here), tasteLine(there)) });
const grindRow = (a: LogEntry, b: LogEntry, rules: Rules): Line => {
  const by = grindChange(b.grind_setting, a.grind_setting, rules);
  return { name: 'Grind', icon: 'grinder', here: dial(a.grind_setting), there: dial(b.grind_setting), by, setting: by !== null && 'grind' };
};
function ratioRow(name: string, here: number, there: number): Line {
  return { name, icon: 'scale', here: `1:${here}`, there: `1:${there}`, by: here === there ? null : sign(here - there, LONGER) };
}
// What the two have in common on most days: the speed of the grinder, the freezer, the age.
function beanRows(a: LogEntry, b: LogEntry, rules: Rules): Line[] {
  const rows: Line[] = [];
  if (a.grind_rpm && b.grind_rpm && a.grind_rpm !== b.grind_rpm) {
    rows.push({ name: 'Grinder speed', icon: 'gauge', here: `${a.grind_rpm} RPM`, there: `${b.grind_rpm} RPM`, by: amount(a.grind_rpm, b.grind_rpm, 'RPM', ['faster', 'slower']), setting: 'speed of the grinder' });
  }
  if (a.frozen !== b.frozen) rows.push({ name: 'Freezer', icon: 'snow', here: a.frozen ? 'From frozen' : 'No', there: b.frozen ? 'From frozen' : 'No', by: 'different', setting: 'freezer' });
  const older = a.days_off_roast - b.days_off_roast;
  rows.push({
    name: 'Beans', icon: 'calendar', here: `Day ${a.days_off_roast}`, there: `Day ${b.days_off_roast}`, by: older === 0 ? null : `${dayCount(Math.abs(older)).replace('\u00a0', ' ')} ${sign(older, ['older', 'fresher'])}`,
    setting: Math.abs(older) > rules.esp.same_inputs.max_days_apart && 'age of the beans',
  });
  return rows;
}

function shotRows(a: Shot, b: Shot, rules: Rules): Line[] {
  const same = rules.esp.same_inputs;
  const far = (x: number, y: number, most: number) => Math.abs(x - y) > most + 1e-9;
  const degrees = (s: Shot) => stateDegrees({ preset: s.tca_preset, level: s.flush_level }, rules);
  const heat = (s: Shot) => `Preset ${s.tca_preset}, ${FLUSH[s.flush_level].toLowerCase()} flush`;
  const hotter = degrees(a) - degrees(b);
  return [
    tasteRow(a.taste, b.taste),
    grindRow(a, b, rules),
    { name: 'In', icon: 'basket', here: `${a.dose_g} g`, there: `${b.dose_g} g`, by: amount(a.dose_g, b.dose_g, 'g', MORE), setting: far(a.dose_g, b.dose_g, same.dose_g) && 'dose' },
    { name: 'Out', icon: 'espresso', here: `${a.yield_g} g`, there: `${b.yield_g} g`, by: amount(a.yield_g, b.yield_g, 'g', MORE), setting: far(a.yield_g, b.yield_g, same.yield_g) && 'yield' },
    ratioRow('Ratio', ratio(a.dose_g, a.yield_g), ratio(b.dose_g, b.yield_g)),
    { name: 'Time', icon: 'stopwatch', here: `${a.time_s} s`, there: `${b.time_s} s`, by: amount(a.time_s, b.time_s, 's', LONGER) },
    ...(a.first_drip_s === null || b.first_drip_s === null ? [] : [{ name: 'First drip', icon: 'drop' as const, here: `${a.first_drip_s} s`, there: `${b.first_drip_s} s`, by: amount(a.first_drip_s, b.first_drip_s, 's', ['later', 'sooner']) }]),
    { name: 'Heat', icon: 'thermometer', here: heat(a), there: heat(b), by: heat(a) === heat(b) ? null : hotter === 0 ? 'different' : sign(hotter, HOTTER), setting: heat(a) !== heat(b) && 'heat' },
    ...(a.feed_method === b.feed_method ? [] : [{ name: 'Beans go in', icon: 'hopper' as const, here: FEED[a.feed_method], there: FEED[b.feed_method], by: 'different', setting: 'way the beans go in' }]),
    ...beanRows(a, b, rules),
  ];
}

function brewRows(a: Brew, b: Brew, rules: Rules): Line[] {
  const { small_miss: near, recipes, techniques } = rules.fil;
  const name = (w: Brew) => recipes.find((r) => r.id === w.recipe_id)?.name ?? w.recipe_id;
  const method = (w: Brew) => (w.plan.technique && techniques[w.plan.technique]?.title) || 'As the recipe says';
  const paper = (w: Brew) => PAPER[w.filter_paper] ?? w.filter_paper;
  const opens = (w: Brew) => valveOpensAt(w.recipe_id, w.plan, rules);
  const [valveA, valveB] = [opens(a), opens(b)];
  const far = (x: number, y: number, most: number) => Math.abs(x - y) > most + 1e-9;
  const pair = (what: string, icon: IconName, say: (w: Brew) => string, setting: string): Line[] => (say(a) === say(b) ? [] : [{ name: what, icon, here: say(a), there: say(b), by: 'different', setting }]);
  return [
    tasteRow(a.taste, b.taste),
    grindRow(a, b, rules),
    { name: 'Coffee', icon: 'bean', here: `${a.dose_g} g`, there: `${b.dose_g} g`, by: amount(a.dose_g, b.dose_g, 'g', MORE), setting: far(a.dose_g, b.dose_g, near.dose_g) && 'coffee' },
    { name: 'Water', icon: 'kettle', here: `${a.water_g} g`, there: `${b.water_g} g`, by: amount(a.water_g, b.water_g, 'g', MORE), setting: far(a.water_g, b.water_g, near.water_g) && 'water' },
    ratioRow('Ratio', ratio(a.dose_g, a.water_g), ratio(b.dose_g, b.water_g)),
    { name: 'Temperature', icon: 'thermometer', here: `${a.water_temp_c} °C`, there: `${b.water_temp_c} °C`, by: amount(a.water_temp_c, b.water_temp_c, '°C', HOTTER), setting: a.water_temp_c !== b.water_temp_c && 'temperature' },
    ...(a.total_time_s === null || b.total_time_s === null ? [] : [{ name: 'Time', icon: 'stopwatch' as const, here: clock(a.total_time_s), there: clock(b.total_time_s), by: amount(a.total_time_s, b.total_time_s, 's', LONGER) }]),
    { name: 'Drained', icon: 'drop', here: DRAWDOWN[a.drawdown], there: DRAWDOWN[b.drawdown], by: other(a.drawdown, b.drawdown) },
    ...(a.recipe_id === b.recipe_id && valveA !== null && valveB !== null && valveA !== valveB
      ? [{ name: 'Valve opens', icon: 'hourglass' as const, here: clock(valveA), there: clock(valveB), by: amount(valveA, valveB, 's', ['later', 'sooner']), setting: 'steep time' }] : []),
    { name: 'Recipe', icon: 'book', here: name(a), there: name(b), by: other(a.recipe_id, b.recipe_id), setting: a.recipe_id !== b.recipe_id && 'recipe' },
    ...pair('Method', 'flag', method, 'method'),
    ...pair('Paper', 'paper', paper, 'paper'),
    ...beanRows(a, b, rules),
  ];
}

// --- What that says about the taste --------------------------------------------------

const list = (words: string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

function verdict(changed: string[], same: boolean, tasted: boolean, last: string): string {
  if (changed.length === 0) return same ? 'The same settings, and the same taste.' : `The same settings, so the difference comes from the ${last} or the beans.`;
  const what = changed.length === 1 ? `Only the ${changed[0]} changed` : `The ${list(changed.map((c, i) => (i ? `the ${c}` : c)))} changed`;
  if (!tasted) return `${what}.`;
  if (same) return `${what}, and it tastes the same.`;
  return changed.length === 1 ? `${what}, so that's the likely reason for the taste.` : `${what}, so the taste can't be put down to one of them.`;
}

// here: the one K looks at. there: one of its `besides`.
export function compareTwo(here: LogEntry, there: LogEntry, rules: Rules = defaultRules): Compared {
  const espresso = isShot(here);
  const all = espresso ? shotRows(here, there as Shot, rules) : brewRows(here, there as Brew, rules);
  const changed = all.flatMap(({ setting }) => setting || []);
  const says = verdict(changed, all[0].by === null, here.taste !== null && there.taste !== null, espresso ? 'puck' : 'pour');
  return { rows: all.map(({ setting: _, ...row }) => row), says };
}
