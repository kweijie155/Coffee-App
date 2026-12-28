// The published recipes that come with the app (recipe_library.json): which of them suit
// a coffee, and looking through them. All of it on the phone: no internet and no Claude.
import { defaultRules, type FoundRecipe, type Good, type LibraryRecipe, type Process, type RoastClass, type Rules, type Way } from '../engine';
import { ROAST_CLASSES } from '../parser/glossary';
import type { ReadRecipe } from '../parser/recipe';
import type { Bean } from '../storage/types';
import { PROCESS, ROAST } from './words';

type Kind = FoundRecipe['kind'];

export const WAY: Record<Way, string> = {
  short: 'Short and strong', classic: 'Classic', longer: 'A little longer', long: 'Long and light', fast: 'Long and fast',
  steep_first: 'Steep, then flow', steep_later: 'Flow, then steep', one_pour: 'One long pour', two_pours: 'Two big pours', small_pours: 'Small pours',
};
export const GOOD: Record<Good, string> = { sweet: 'Sweeter', bright: 'Brighter', body: 'More body', clean: 'Cleaner', milk: 'With milk', quick: 'Quick', two: 'For two' };
const SAID: Record<Good, string> = { sweet: 'sweeter', bright: 'brighter', body: 'with more body', clean: 'cleaner', milk: 'good with milk', quick: 'quick', two: 'enough for two' };

export interface About { coffee: string; roaster: string; origin: string | null; roast: RoastClass; process: Process }
export const aboutCoffee = (bean: Bean, roaster: string): About => ({
  coffee: bean.coffee_name, roaster, origin: bean.origin_country, roast: bean.roast_class_resolved, process: bean.process_normalised,
});

// --- Which ones fit -----------------------------------------------------------------

// Why a recipe is worth a look for this coffee, the strongest reason first.
export type Why = 'coffee' | 'roaster' | 'origin' | 'roast' | null;
export interface Fitting { recipe: LibraryRecipe; why: Why }

const plain = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
const words = (text: string) => plain(text).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// "Square Mile" in "Square Mile Coffee Roasters", but not "ONA" in "Arizona".
const named = (text: string, names: string[] = []) => names.some((n) => ` ${words(text)} `.includes(` ${words(n)} `));

// How many roast levels away from the nearest one it is for.
const away = ({ roasts }: LibraryRecipe, level: RoastClass) => Math.min(...roasts.map((r) => Math.abs(ROAST_CLASSES.indexOf(r) - ROAST_CLASSES.indexOf(level))));
const NEAR = 1;

// match_order in recipe_library.json. The first number that differs decides.
function points(r: LibraryRecipe, a: About, brewer: string): number[] {
  const roaster = named(a.roaster, r.roasters);
  const from = away(r, a.roast);
  const process = !r.processes ? 1 : r.processes.includes(a.process) ? 2 : 0;
  const country = a.origin !== null && (r.origins ?? []).includes(a.origin);
  return [
    Number(named(a.coffee, r.coffees) && (roaster || !a.roaster)),
    Number(roaster),
    country && from <= NEAR ? 1 + Number(process > 0) : 0,
    -from,
    Number(!r.origins), // one for another country may suit less
    process,
    Number(r.gear?.includes(brewer) ?? false),
  ];
}

const whyOf = ([coffee, roaster, origin, roast]: number[]): Why => (coffee ? 'coffee' : roaster ? 'roaster' : origin ? 'origin' : roast === 0 ? 'roast' : null);

// All of them, the ones that suit this coffee best first.
export function ranked(kind: Kind, about: About, { lib, gear }: Rules = defaultRules): Fitting[] {
  const brewer = gear.filter_brewer.id === 'hario_switch' ? 'Switch' : gear.filter_brewer.name;
  return lib.recipes
    .filter((r) => r.kind === kind)
    .map((recipe) => ({ recipe, score: points(recipe, about, brewer) }))
    .sort((a, b) => { const i = a.score.findIndex((n, at) => n !== b.score[at]); return i < 0 ? 0 : b.score[i] - a.score[i]; })
    .map(({ recipe, score }) => ({ recipe, why: whyOf(score) }));
}

// The best of each way of making it, so K gets different ideas and not three times 1:2.
export function suggestions(kind: Kind, about: About, rules: Rules = defaultRules, most = 3): Fitting[] {
  const fit = ranked(kind, about, rules).filter(({ recipe, why }) => why !== null || away(recipe, about.roast) <= NEAR);
  return fit.filter(({ recipe }, i) => fit.findIndex((f) => f.recipe.way === recipe.way) === i).slice(0, most);
}

const A: Record<Process, string> = { washed: 'a washed coffee', natural: 'a natural', honey: 'a honey', experimental: 'an experimental coffee', wet_hulled: 'a wet-hulled coffee' };
const level = (r: RoastClass) => ROAST[r].toLowerCase();

export function reason({ recipe: r, why }: Fitting, about: About): string {
  if (why === 'coffee') return 'Made for this coffee';
  if (why === 'roaster') return 'From the roaster of this coffee';
  if (why === 'origin') return `For ${r.processes?.includes(about.process) ? A[about.process] : 'a coffee'} from ${about.origin}`;
  const [first, last] = [r.roasts[0], r.roasts.at(-1)!];
  return why === 'roast' ? `For ${level(about.roast)} roasts` : `For ${first === last ? '' : `${level(first)} to `}${level(last)} roasts`;
}

// --- Looking through them -------------------------------------------------------------

const said = (r: LibraryRecipe) => plain([
  r.by, r.name, r.about, r.gear, r.grinder, WAY[r.way], ...r.good.map((g) => GOOD[g]), ...r.roasts.map((x) => ROAST[x]), ...(r.processes ?? []).map((p) => PROCESS[p]), ...(r.origins ?? []), ...(r.roasters ?? []), ...(r.coffees ?? []),
].join(' '));

export function matching(all: Fitting[], text: string, good: Good | null = null): Fitting[] {
  const typed = plain(text).split(/\s+/).filter(Boolean);
  return all.filter(({ recipe }) => (good === null || recipe.good.includes(good)) && typed.every((w) => said(recipe).includes(w)));
}

// --- Adding one -------------------------------------------------------------------------

const FIT: Partial<Record<NonNullable<Why>, FoundRecipe['fit']>> = { coffee: 'this_coffee', roaster: 'this_roaster', origin: 'similar_coffee' };
const nameOf = (r: LibraryRecipe) => `${r.by}, ${r.name}`;

// In the form that every recipe from elsewhere has.
export function asRead({ recipe: r, why }: Fitting): ReadRecipe {
  const good = r.good.map((g) => SAID[g]).join(', ');
  return {
    kind: r.kind, by: nameOf(r), url: r.url, fit: (why && FIT[why]) ?? null, why: `${good[0].toUpperCase()}${good.slice(1)}.`,
    dose_g: r.dose_g ?? null, out_g: r.out_g ?? null, ratio: r.ratio ?? null, temp_c: r.temp_c ?? null, time_s: r.time_s ? [r.time_s[0], r.time_s[1]] : null, from_first_drip: false,
    gear: r.gear ?? '', grinder: r.grinder ?? '', grind: r.grind ?? '', notes: r.notes ?? '',
    steps: (r.steps ?? []).map(({ at_s, to_g = null, say, valve = null }) => ({ at_s, to_g, say, valve })),
  };
}

export const isAdded = (bean: Bean, recipe: LibraryRecipe): boolean => bean.recipes?.some((r) => r.url === recipe.url && r.by === nameOf(recipe)) ?? false;
