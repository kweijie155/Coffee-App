// The recipes from elsewhere that K added to a coffee, and which of them it uses
// instead of the app's own.
import type { FoundRecipe } from '../engine';
import type { ReadRecipe } from '../parser/recipe';
import { newId } from '../storage/db';
import type { Bean } from '../storage/types';
import { draftRecipes } from './draft';
import type { LogData } from './log';

type Kind = FoundRecipe['kind'];

export const recipeInUse = (bean: Bean | undefined, kind: Kind): FoundRecipe | null =>
  bean?.recipes?.find((r) => r.kind === kind && r.id === bean.recipe_in_use?.[kind]) ?? null;

// id: null goes back to the app's own.
export function usingRecipe(bean: Bean, kind: Kind, id: string | null): Bean {
  const { [kind]: _before, ...others } = bean.recipe_in_use ?? {};
  return { ...bean, recipe_in_use: id === null ? others : { ...others, [kind]: id } };
}

export function withRecipe(bean: Bean, recipe: FoundRecipe, use = true): Bean {
  const added = { ...bean, recipes: [...(bean.recipes ?? []), recipe] };
  return use ? usingRecipe(added, recipe.kind, recipe.id) : added;
}

export function withoutRecipe(bean: Bean, id: string): Bean {
  const recipe = bean.recipes?.find((r) => r.id === id);
  const left = { ...bean, recipes: bean.recipes?.filter((r) => r.id !== id) };
  return recipe && bean.recipe_in_use?.[recipe.kind] === id ? usingRecipe(left, recipe.kind, null) : left;
}

// What a recipe says, to tell whether two are the same.
const said = (r: ReadRecipe | FoundRecipe) => {
  const { id: _id, added_at: _at, on_bag: _bag, page_seen: _seen, ...rest } = r as FoundRecipe;
  return JSON.stringify(Object.entries(rest).sort());
};
const each = <T extends ReadRecipe>(recipes: T[]) => recipes.filter((r, i) => recipes.findIndex((o) => said(o) === said(r)) === i);

// The ones this coffee has already are left out.
export function addRecipes(bean: Bean, read: ReadRecipe[], now: Date): { bean: Bean; added: FoundRecipe[] } {
  const before = bean.recipes ?? [];
  const added = each(read).filter((r) => !before.some((b) => said(b) === said(r))).map((r) => ({ id: newId(), added_at: now.toISOString(), ...r }));
  return { bean: added.length ? { ...bean, recipes: [...before, ...added] } : bean, added };
}

// A shot or a brew made with a recipe needs it, an unsaved one too, so that one
// can't be removed.
export const isUsed = (id: string, { shots, brews }: Pick<LogData, 'shots' | 'brews'>): boolean =>
  shots.some((s) => s.recipe_id === id) || brews.some((b) => b.recipe_id === id) || draftRecipes().includes(id);

interface OnTheBag {
  by: string; // the roaster, for a recipe that doesn't say whose it is
  start: boolean | null; // whether the coffee uses them. Null leaves that as it was, and uses a first one
  used: (id: string) => boolean;
  now: Date;
}

// The recipes in the text on the bag, as that text now reads. One that says the
// same stays the same recipe, with its shots. Otherwise the new one takes its
// place, and the old one stays in the list only if something was made with it.
export function withBagRecipes(bean: Bean, read: ReadRecipe[], { by, start, used, now }: OnTheBag): Bean {
  const before = bean.recipes ?? [];
  if (before.length + read.length === 0) return bean;
  const onBag = before.filter((r) => r.on_bag);
  const printed = each(read).map((r): FoundRecipe => {
    const filled = { ...r, by: r.by || by, fit: r.fit ?? ('this_coffee' as const), on_bag: true as const };
    const same = onBag.find((o) => said({ ...filled, by: o.by }) === said(o)); // a roaster's name can be corrected too
    return same ? { ...same, by: filled.by } : { id: newId(), added_at: now.toISOString(), ...filled };
  });
  const kept = before.flatMap((r): FoundRecipe[] => {
    const still = printed.find((p) => p.id === r.id);
    if (still || !r.on_bag) return [still ?? r];
    const { on_bag: _gone, ...old } = r;
    return used(r.id) ? [old] : [];
  });
  const recipes = [...kept, ...printed.filter((p) => !before.some((r) => r.id === p.id))];

  const inUse = { ...bean.recipe_in_use };
  for (const kind of ['espresso', 'filter'] as const) {
    const first = printed.find((r) => r.kind === kind);
    const wasPrinted = onBag.some((r) => r.id === inUse[kind]);
    if (first && (start ?? (wasPrinted || (!inUse[kind] && !onBag.some((r) => r.kind === kind))))) {
      if (!printed.some((r) => r.id === inUse[kind])) inUse[kind] = first.id;
    } else if (start === false ? wasPrinted : !recipes.some((r) => r.id === inUse[kind])) delete inUse[kind];
  }
  return { ...bean, recipes, recipe_in_use: inUse };
}

// What the tick "Start from this recipe" says before K touches it. A new coffee
// does. A saved one keeps what it had: a text that was only a note until now
// doesn't change its recipe because K corrects something else.
export function startsFromBag(bean: Bean | null, read: ReadRecipe[], sameText: boolean): boolean {
  if (!bean) return true;
  if (sameText && !bean.recipes?.some((r) => r.on_bag)) return false;
  const after = withBagRecipes(bean, read, { by: '', start: null, used: () => false, now: new Date(0) });
  return (after.recipes ?? []).some((r) => r.on_bag && after.recipe_in_use?.[r.kind] === r.id);
}
