import type { ReadRecipe } from '../parser/recipe';
import { recipeLine } from '../parser/recipeText';
import { sentence } from '../app/words';
import { Icon } from './Icon';

// The recipes the app sees in a text: what each one is, and whose.
export const ReadRecipes = ({ recipes }: { recipes: ReadRecipe[] }) => (
  <ul className="recipes-read">
    {recipes.map((r, i) => (
      <li key={i}>
        <Icon name={r.kind} />
        <span><span className="visually-hidden">{r.kind === 'espresso' ? 'Espresso' : 'Filter'}: </span>{sentence(recipeLine(r))}</span>
        {[r.by, [r.grinder, r.grind].filter(Boolean).join(', ')].filter(Boolean).map((more) => <small key={more}>{more}</small>)}
      </li>
    ))}
  </ul>
);
