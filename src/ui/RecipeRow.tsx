import { Link } from 'react-router';
import { recipeInUse } from '../app/recipes';
import { recipeName, type FoundRecipe } from '../engine';
import type { Bean } from '../storage/types';
import { Icon, type IconName } from './Icon';

// Which recipe a coffee uses, and the way to the others. own: what the app's own is
// called.
export function RecipeRow({ to, bean, kind, icon = 'book', own = 'The app\'s own recipe', onOpen }: { to: string; bean: Bean; kind: FoundRecipe['kind']; icon?: IconName; own?: string; onOpen?: () => void }) {
  const used = recipeInUse(bean, kind);
  const found = (bean.recipes ?? []).filter((r) => r.kind === kind).length;
  return (
    <Link className="recipe-row" to={to} onClick={onOpen}>
      <Icon name={icon} />
      <strong>{used ? recipeName(used) : own}</strong>
      <span>{used ? 'Worked out for your gear' : found ? `You have ${found} from elsewhere` : 'See how others brew it'}</span>
      <Icon name="next" />
    </Link>
  );
}
