import { Link } from 'react-router';
import { recipeInUse } from '../app/recipes';
import { recipeName, type FoundRecipe } from '../engine';
import type { Bean } from '../storage/types';
import { Icon, type IconName } from './Icon';

// Which recipe a coffee uses, and the way to the others. own: what the app's own is
// called. title: what it is for, where that isn't clear from the screen.
export function RecipeRow({ to, bean, kind, icon = 'book', title, own = 'The app\'s own recipe', onOpen }: { to: string; bean: Bean; kind: FoundRecipe['kind']; icon?: IconName; title?: string; own?: string; onOpen?: () => void }) {
  const used = recipeInUse(bean, kind);
  const found = (bean.recipes ?? []).filter((r) => r.kind === kind).length;
  const name = used ? recipeName(used) : own;
  return (
    <Link className="recipe-row" to={to} onClick={onOpen}>
      <Icon name={icon} />
      <strong>{title ?? name}</strong>
      {title
        ? <span>{used ? `${name}, for your gear` : found ? `${name}, and ${found} other${found === 1 ? '' : 's'}` : `${name}, or find another`}</span>
        : <span>{used ? 'Worked out for your gear' : found ? `You have ${found} from elsewhere` : 'See how others brew it'}</span>}
      <Icon name="next" />
    </Link>
  );
}
