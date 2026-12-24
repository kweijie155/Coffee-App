// Carries a recipe from elsewhere over to K's gear (07, "Recipes from
// elsewhere"). Every number is in conversion.json. The result goes through the
// same engine as the app's own recipes, with the same limits and trace.
import { logFlow } from './learn';
import { pyRound, roundTo } from './round';
import { defaultRules, type FilterRecipeRule, type FilterStep, type GrinderChart, type Rules } from './rules';
import type { EspressoSource, FoundRecipe, FoundStep } from './types';
import { mmss, timeWindow } from './window';

const clamp = (x: number, [low, high]: number[]) => Math.min(high, Math.max(low, x));

// Lower case, without accents, a point in decimals, and "microns" for its sign.
const plain = (text: string) =>
  text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/(\d),(\d)/g, '$1.$2').replace(/(\d)\s*(?:μm|um|microns?)(?![a-z])/g, '$1 microns');

// A name as a whole word, with any sign or none where it has a space.
const nameIn = (name: string) => new RegExp(`(^|[^a-z0-9])${name.replaceAll(' ', '[^a-z0-9]*')}(?![a-z0-9])`);
const longestIn = <T extends { name: string }>(names: T[], text: string): T | undefined =>
  names.filter(({ name }) => nameIn(name).test(text)).sort((a, b) => b.name.length - a.name.length)[0];

// --- The grinder -----------------------------------------------------------------

// On the chart, or known not to be on it.
const grinderNames = ({ conv }: Rules) => [...conv.other_grinders.map((name) => ({ name, chart: null })), ...conv.grinders.flatMap((chart) => chart.names.map((name) => ({ name, chart })))];
// Without the names, whose numbers aren't settings: C40, EK43, Ode Gen 2.
const withoutNames = (text: string, rules: Rules) => grinderNames(rules).reduce((rest, { name }) => rest.replace(nameIn(name), ' '), text).replace(/\b(?:gen|mk|version|v)\s*\d+\b/g, ' ');

// The grinder in a line of text. rest is the line without it, and without what
// can't be its setting. letters says how sure it is: two or three can be a lot.
export function grinderIn(text: string, rules: Rules = defaultRules): { name: string; rest: string; letters: number } | null {
  const said = plain(text);
  const named = longestIn(grinderNames(rules), said);
  if (!named) return null;
  const maker = named.chart ? plain(named.chart.name.split(' ')[0]) : '';
  const rest = withoutNames(said, rules).replace(OTHER_MEASURES, ' ');
  return { name: named.chart?.name ?? text.trim(), rest: rest.replace(maker, ' '), letters: maker && maker !== named.name && said.includes(maker) ? Infinity : named.name.length };
}

const UNITS = { click: 'click', tick: 'click', notch: 'click', rotation: 'rotation', turn: 'rotation', revolution: 'rotation', number: 'number' } as const;
const UNIT = Object.keys(UNITS).join('|');
const OTHER_MEASURES = /\d+(?:\.\d+)?\s*(?:rpm|microns|grams?|g|bar|°?c|seconds?|secs?|s|%)(?![a-z])/g;

// The ways to read a setting such as "7.5": a decimal, a rotation and a number,
// or a number and a tick. A part can't be worth as much as one of the part
// before it, or it would have been written there.
function valuesOf(setting: string, { dotted = [] }: GrinderChart): number[] {
  const parts = setting.split('.').map(Number);
  const worths = parts.length < 2 ? [] : [dotted.slice(0, parts.length), dotted.slice(-parts.length)];
  const sums = worths
    .filter((worth) => worth.length === parts.length && parts.every((p, i) => i === 0 || pyRound(p * worth[i], 2) < worth[i - 1]))
    .map((worth) => parts.reduce((sum, p, i) => sum + p * worth[i], 0));
  return parts.length > 2 ? sums : [...sums, Number(setting)];
}

function readings(text: string, g: GrinderChart): number[] {
  // "2 rotations and 20 clicks", "22-26 clicks": the first of each unit.
  const worth = { ...(g.unit === 'clicks' ? { click: 1 } : {}), ...g.units };
  const counted = new Map<'click' | 'rotation' | 'number', number>();
  for (const [, from, to = from, word] of text.matchAll(new RegExp(`(\\d+(?:\\.\\d+)?)(?:\\s*(?:-|to)\\s*(\\d+(?:\\.\\d+)?))?\\s*(${UNIT})(?:e?s)?(?![a-z])`, 'g'))) {
    const unit = UNITS[word as keyof typeof UNITS];
    if (!counted.has(unit)) counted.set(unit, (Number(from) + Number(to)) / 2);
  }
  if (counted.size > 0) return [[...counted].reduce((sum, [unit, n]) => sum + n * (worth[unit] ?? NaN), 0)];

  const [, from, to = from] = (g.unit === 'µm' ? text : text.replace(OTHER_MEASURES, ' ')).match(/(\d+(?:\.\d+)*)(?:\s*(?:-|to)\s*(\d+(?:\.\d+)*))?/) ?? [];
  if (from === undefined) return [];
  const upper = valuesOf(to, g);
  return valuesOf(from, g).map((low, i) => (low + (upper[i] ?? low)) / 2);
}

// A setting of their dial, the way they wrote theirs: "1.6.3" next to "2.2.0". The
// marks of some dials aren't decimals, and are always written like that.
function written(x: number, { dotted }: GrinderChart, text: string): string {
  const said = text.replace(OTHER_MEASURES, ' ').match(/\d+(?:\.\d+)*/)?.[0].split('.').length ?? 1;
  if (!dotted || (said === 1 && Number.isInteger(dotted.at(-1)! * 10))) return String(pyRound(x, 1));
  let left = x;
  const parts = dotted.map((worth, i) => {
    const n = i === dotted.length - 1 ? Math.round(left / worth) : Math.floor(left / worth + 1e-6);
    left -= n * worth;
    return n;
  });
  while (parts.length > said && parts[0] === 0) parts.shift();
  return parts.join('.');
}

export interface OnDial {
  grinder: string;
  theirs: number; // in the unit of their dial
  ends: [string, string]; // their finest and coarsest V60 setting
  unit: string;
  place: number; // where theirs is in that range, 0 to 1
  setting: number; // the same place on this grinder's dial
}

// A V60 setting of another grinder on this one's dial. Null for a grinder that
// isn't on the chart, or a setting that can't be for filter coffee.
export function onDial(grinder: string, grind: string, rules: Rules = defaultRules): OnDial | null {
  const { conv, gear } = rules;
  const names = grinderNames(rules);
  const [theirGrinder, theirGrind] = [plain(grinder), plain(grind)];
  const named = longestIn(names, theirGrinder) ?? longestIn(names, theirGrind);
  const setting = withoutNames(theirGrind, rules);
  const inMicrons = /\d microns/.test(setting) ? conv.grinders.find((g) => g.unit === 'µm') : undefined;

  for (const chart of [named?.chart, inMicrons]) {
    if (!chart) continue;
    const [low, high] = chart.v60;
    const [finest, coarsest] = conv.filter_grind.place_limits;
    const place = (x: number) => (x - low) / (high - low);
    const theirs = readings(setting, chart).find((x) => place(x) >= finest && place(x) <= coarsest);
    if (theirs === undefined) continue;
    const [mine, upTo] = gear.grinder.published_settings.v60_chart.range;
    return {
      grinder: chart.name, theirs: pyRound(theirs, 2), ends: [written(low, chart, setting), written(high, chart, setting)], unit: chart.unit ?? '', place: pyRound(place(theirs), 2),
      setting: clamp(pyRound(mine + place(theirs) * (upTo - mine), 1), [gear.grinder.dial.min, gear.grinder.dial.max]),
    };
  }
  return null;
}

// How coarse a word is, as a name in brewer_offsets_steps_from_filter_anchor:
// "medium-fine" is as coarse as the 1-cup V60.
export function grindWords(text: string, { conv }: Rules = defaultRules): string | null {
  const words = plain(text).replace(/[^a-z]+/g, ' ').replace(/ (?:to|and) /g, ' ');
  return longestIn(conv.grind_words.flatMap(({ words: names, offset_as }) => names.map((name) => ({ name, offset_as }))), words)?.offset_as ?? null;
}

// --- Espresso --------------------------------------------------------------------

const nameOf = (recipe: FoundRecipe) => recipe.by || (recipe.on_bag ? 'the recipe on the bag' : 'a recipe you added');
export function recipeName(recipe: FoundRecipe): string {
  const name = nameOf(recipe);
  return name[0].toUpperCase() + name.slice(1);
}
const ratioOf = ({ ratio, dose_g, out_g }: FoundRecipe) => ratio ?? (dose_g && out_g ? out_g / dose_g : null);

// Their ratio, dose and temperature. Their time moves the time window, and the
// grind with it. Their grinder setting stays theirs.
export function espressoSource(recipe: FoundRecipe, rules: Rules = defaultRules): EspressoSource {
  const { esp } = rules;
  const ranges = Object.values(esp.roast_baselines).map((b) => b.ratio_range);
  const ratio = ratioOf(recipe);
  let shift = 0;
  let steps = 0;
  if (recipe.time_s) {
    const middle = ([low, high]: [number, number]) => (low + high) / 2;
    const dose = recipe.dose_g ?? esp.default_recipe.dose_g;
    const usual = middle(timeWindow(dose, dose * (ratio ?? esp.default_recipe.ratio), rules));
    const theirs = middle(recipe.time_s) + (recipe.from_first_drip ? esp.sensitivity_model.first_drip_default_s : 0);
    const { max_shift_s: max } = esp.learning.window_centre;
    shift = clamp(pyRound(theirs - usual), [-max, max]);
    steps = pyRound((logFlow(usual, null, rules) - logFlow(usual + shift, null, rules)) / esp.sensitivity_model.b_prior_per_step, 2);
  }
  return {
    by: nameOf(recipe),
    dose_g: recipe.dose_g,
    ratio: ratio === null ? null : pyRound(clamp(ratio, [Math.min(...ranges.map((r) => r[0])), Math.max(...ranges.map((r) => r[1]))]), 2),
    temp_c: recipe.temp_c,
    window_shift_s: shift,
    grind_steps: steps,
  };
}

// --- Filter ----------------------------------------------------------------------

// Where the valve is at the start. A recipe whose first word about it is "open"
// some way in had it closed until then, and the other way round.
function valveAtStart(steps: FoundStep[]): 'open' | 'closed' | null {
  const i = steps.findIndex((s) => s.valve !== null);
  if (i < 1) return steps[i]?.valve ?? null;
  return steps[i].valve === 'open' ? 'closed' : 'open';
}

// The most water that stands behind the closed valve.
function heldBack(steps: FoundStep[], start: 'open' | 'closed'): number {
  let valve = start;
  let [poured, atClosing, most] = [0, 0, 0];
  for (const s of steps) {
    if (s.valve === 'closed' && valve === 'open') atClosing = poured;
    valve = s.valve ?? valve;
    poured = s.to_g ?? poured;
    if (valve === 'closed') most = Math.max(most, poured - atClosing);
  }
  return most;
}

// A filter recipe in the form of the ones in filter_rules.json, for the Switch
// 02. "found" holds the parts the engine treats differently.
export function filterRule(recipe: FoundRecipe, rules: Rules = defaultRules): FilterRecipeRule {
  const { conv, fil } = rules;
  const { dose_g: doseMark, water_g: waterMark } = conv.rounding;
  const names = conv.brewers.flatMap((b) => b.names.map((name) => ({ name, brewer: b })));
  const brewer = longestIn(names, plain(recipe.gear))?.brewer ?? conv.brewers.find((b) => b.kind === 'cone')!;
  const start = valveAtStart(recipe.steps);
  const closes = start === 'closed' || recipe.steps.some((s) => s.valve === 'closed');
  // A Switch whose valve stays open is a V60.
  const kind = brewer.kind === 'switch' && start && !closes ? 'cone' : brewer.kind;
  const own = fil.recipes.find((r) => r.id === brewer.without_pours)!;

  const ratio = ratioOf(recipe) ?? own.water_g! / own.dose_g!;
  const told = recipe.out_g ?? (recipe.dose_g ? recipe.dose_g * ratio : own.water_g!);
  const poured = Math.max(0, ...recipe.steps.map((s) => s.to_g ?? 0));
  const opening = recipe.steps.findLastIndex((s) => s.valve === 'open');
  // Their steps count when the pours add up to all the water and, with a valve
  // that closes, when they say when it opens again.
  const theirs = kind !== 'other' && poured >= told - waterMark && (kind === 'cone' || (closes && opening > 0));

  // The size: theirs, or as much as fits.
  const water = theirs ? Math.max(told, poured) : kind === 'other' ? own.water_g! : told;
  const held = theirs && kind === 'switch' ? heldBack(recipe.steps, start!) : water;
  const most = kind === 'cone' ? conv.valve_open.max_water_g : conv.valve_closed.max_water_g;
  const size = held > most ? roundTo((water * most) / held, waterMark) : water;
  const dose = recipe.dose_g && kind !== 'other' && size === water ? recipe.dose_g : roundTo(size / ratio, doseMark);
  const scaled = (g: number, of: number) => (g >= of - waterMark ? size : size === of ? g : roundTo((g * size) / of, waterMark));

  const steps: FilterStep[] = theirs
    ? recipe.steps.map(({ to_g, say, valve, ...step }, i) => {
        const at_s = i === 0 ? 0 : step.at_s; // the clock starts with the first one
        return {
          t: mmss(at_s), at_s, action: say, say,
          ...(to_g === null ? {} : { to_g: scaled(to_g, poured) }),
          ...(kind === 'cone' ? {} : { valve: i === 0 ? start! : (valve ?? undefined), ...(i >= opening ? { with_valve: true } : {}) }),
        };
      })
    : own.steps!.map((s) => ({
        ...s,
        ...(s.to_g === undefined ? {} : { to_g: scaled(s.to_g, own.water_g!) }),
        ...(s.to_g_range === undefined ? {} : { to_g_range: s.to_g_range.map((g) => scaled(g, own.water_g!)) }),
      }));

  // How long it takes in all. Another method's time says nothing about this one.
  const clock = ([low, high]: number[]) => `${mmss(low)}-${mmss(high)}`;
  const { tolerance_s: room } = conv.total_time;
  const lastPour = steps.findLast((s) => s.to_g !== undefined)!.at_s!;
  const drained = kind === 'cone' ? conv.valve_open.drain_s.map((s) => lastPour + s) : own.drawdown_s!.map((s) => steps.findLast((x) => x.valve === 'open')!.at_s! + s);
  const time = recipe.time_s && (theirs || kind === 'cone') ? (recipe.time_s[0] === recipe.time_s[1] ? [recipe.time_s[0] - room, recipe.time_s[1] + room] : recipe.time_s) : drained;

  const { valve_open, valve_closed } = conv;
  const usual = kind !== 'cone' ? valve_closed.offset_as : dose >= valve_open.large_from_g ? valve_open.large_offset_as : valve_open.offset_as;
  const by = nameOf(recipe);
  return {
    id: recipe.id,
    name: recipeName(recipe),
    brewer: rules.gear.filter_brewer.id,
    dose_g: dose,
    water_g: size,
    prepare: kind === 'cone' ? valve_open.prepare : start === 'open' && theirs ? valve_open.prepare_for_later : fil.recipes.find((r) => r.id === 'hoffmann_switch')!.prepare,
    steps,
    target_total: clock(time),
    found: {
      temp_c: recipe.temp_c,
      offset_as: (kind === 'other' ? null : grindWords(recipe.grind, rules)) ?? usual,
      on_dial: kind === 'other' ? null : (onDial(recipe.grinder, recipe.grind, rules)?.setting ?? null),
      method: theirs ? 'theirs' : own.id,
      kind,
      asked_g: water,
    },
    tag: `sourced: ${by}`,
  };
}

// The rules with K's own filter recipes next to the app's, so every function
// that takes rules can use them.
export function withRecipes(recipes: FoundRecipe[], rules: Rules = defaultRules): Rules {
  const found = recipes.filter((r) => r.kind === 'filter').map((r) => filterRule(r, rules));
  return found.length ? { ...rules, fil: { ...rules.fil, recipes: [...rules.fil.recipes, ...found] } } : rules;
}
