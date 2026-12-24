import { siteOf } from '../claude/stream';
import type { ReadRecipe } from '../parser/recipe';
import { recipeLine } from '../parser/recipeText';
import { sentence } from '../app/words';
import { Icon } from './Icon';

// Claude can name a page that it never came across, or none.
export const unseen = ({ url }: Pick<ReadRecipe, 'url'>) => (url ? `${siteOf(url)} didn't come up in the search, so check the numbers there.` : 'Claude names no page for it, so be careful with the numbers.');

// The recipes the app sees in a text: what each one is, and whose.
export const ReadRecipes = ({ recipes }: { recipes: ReadRecipe[] }) => (
  <ul className="recipes-read">
    {recipes.map((r, i) => (
      <li key={i}>
        <Icon name={r.kind} />
        <span><span className="visually-hidden">{r.kind === 'espresso' ? 'Espresso' : 'Filter'}: </span>{sentence(recipeLine(r))}</span>
        {[r.by, [r.grinder, r.grind].filter(Boolean).join(', ')].filter(Boolean).map((more) => <small key={more}>{more}</small>)}
        {r.page_seen === false && <small className="caution">{unseen(r)}</small>}
      </li>
    ))}
  </ul>
);
