// The recipes from elsewhere that K added to a coffee, and which of them it uses
// instead of the app's own.
import type { FoundRecipe } from '../engine';
import type { Bean } from '../storage/types';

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
