import type { ReadRecipe } from '../parser/recipe';
import { recipeLine } from '../parser/recipeText';
import { sentence } from '../app/words';
import { Icon } from './Icon';

// The recipes the app sees in a text, a line for each.
export const ReadRecipes = ({ recipes }: { recipes: ReadRecipe[] }) => (
  <ul className="recipes-read">
    {recipes.map((r, i) => <li key={i}><Icon name={r.kind} /><span><span className="visually-hidden">{r.kind === 'espresso' ? 'Espresso' : 'Filter'}: </span>{sentence(recipeLine(r))}</span></li>)}
  </ul>
);
